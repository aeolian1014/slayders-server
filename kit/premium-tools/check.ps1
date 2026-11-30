<#
.SYNOPSIS
    check.ps1 — layout checker for premium PPTX decks via PowerPoint COM.

.USAGE
    powershell -File check.ps1 -Deck <path-to.pptx>

.OUTPUT
    JSON array to stdout: per-slide list of problems.
    Each problem: { slide, type, detail }
    Types: overflow, overlap, offslide, margin, tiny, empty
    Exit code = total number of errors (0 = clean deck).

NOTE: PowerPoint COM returns all dimensions in POINTS (1 inch = 72 points).
      LAYOUT_WIDE = 13.333 in x 7.5 in = 960 pt x 540 pt
#>
param(
    [Parameter(Mandatory=$true)][string]$Deck
)

$ErrorActionPreference = "Stop"

# ── constants in POINTS (72 pt = 1 inch) ─────────────────────────────────────
$SLIDE_W_PT   = 960.0    # 13.333 in * 72
$SLIDE_H_PT   = 540.0    # 7.5 in * 72
$MARGIN_PT    = 32.4     # 0.45 in * 72
$TINY_PT      = 12       # minimum font size for normal text
$FOOTER_PT    = 9        # minimum font size for footer / page-number text
$EMPTY_RATIO  = 0.45     # largest empty area > this fraction of slide = error
$FUZZ         = 1.0      # 1 pt fuzz to avoid float noise
$MAX_WORDS    = 45       # body words per slide (header/footer strips not counted)
$GIANT_PT     = 54       # a slide without a big picture or chart needs text at least this big
$picSlides    = 0

# ── helpers ───────────────────────────────────────────────────────────────────
function ShapeRect($shape) {
    # Returns {L, T, R, B} in points
    $l = [double]$shape.Left
    $t = [double]$shape.Top
    $w = [double]$shape.Width
    $h = [double]$shape.Height
    return @{ L=$l; T=$t; R=($l+$w); B=($t+$h) }
}

function Intersects($a, $b) {
    return ($a.L -lt $b.R) -and ($a.R -gt $b.L) -and ($a.T -lt $b.B) -and ($a.B -gt $b.T)
}

function HasText($shape) {
    try {
        if (-not $shape.HasTextFrame) { return $false }
        $t = $shape.TextFrame.TextRange.Text
        return ($null -ne $t -and $t.Trim() -ne '')
    } catch { return $false }
}

function IsFooterLike($shape) {
    # Shape whose top edge is in the bottom ~0.6 in (43 pt) of the slide
    return ([double]$shape.Top -ge ($SLIDE_H_PT - 43))
}

function IsPicture($shape) {
    # msoPicture=13, msoLinkedPicture=12, msoMedia=15
    try { return ($shape.Type -in @(12, 13, 15)) } catch { return $false }
}

function IsScrim($shape) {
    # A non-picture filled shape with minimal text, acting as a colour overlay
    try {
        if (IsPicture $shape) { return $false }
        $ft = $shape.Fill.Type  # 1=solid,2=pattern,3=gradient,9=none
        if ($ft -eq 9 -or $ft -eq 0) { return $false }
        # Large text means it's a real content shape, not a scrim
        if (HasText $shape) {
            $len = $shape.TextFrame.TextRange.Text.Trim().Length
            if ($len -gt 30) { return $false }
        }
        return $true
    } catch { return $false }
}

function MinFontPt($shape) {
    $minPt = 9999.0
    try {
        $tr = $shape.TextFrame.TextRange
        for ($i = 1; $i -le $tr.Runs().Count; $i++) {
            $run = $tr.Runs($i)
            $pt  = [double]$run.Font.Size
            if ($pt -gt 0 -and $pt -lt $minPt) { $minPt = $pt }
        }
    } catch {}
    # Fallback: check paragraphs
    if ($minPt -eq 9999) {
        try {
            $tr = $shape.TextFrame.TextRange
            for ($i = 1; $i -le $tr.Paragraphs().Count; $i++) {
                $pt = [double]$tr.Paragraphs($i).Font.Size
                if ($pt -gt 0 -and $pt -lt $minPt) { $minPt = $pt }
            }
        } catch {}
    }
    return $minPt
}

# ── open PowerPoint ───────────────────────────────────────────────────────────
$absPath = (Resolve-Path $Deck).Path
$ppt  = New-Object -ComObject PowerPoint.Application
$pres = $ppt.Presentations.Open($absPath, $true, $false, $false)

$allErrors = @()

try {
    foreach ($slide in $pres.Slides) {
        $sIdx = [int]$slide.SlideIndex
        $shapes = @($slide.Shapes | ForEach-Object { $_ })
        $errs = @()

        # ── offslide ─────────────────────────────────────────────────────────
        foreach ($sh in $shapes) {
            $r = ShapeRect $sh
            if ($r.L -lt (-$FUZZ) -or $r.T -lt (-$FUZZ) -or
                $r.R -gt ($SLIDE_W_PT + $FUZZ) -or $r.B -gt ($SLIDE_H_PT + $FUZZ)) {
                $rnd = { param($x) [math]::Round($x,1) }
                $errs += @{ slide=$sIdx; type='offslide';
                    detail="shape '$($sh.Name)' rect [$(& $rnd $r.L),$(& $rnd $r.T),$(& $rnd $r.R),$(& $rnd $r.B)] pt" }
            }
        }

        # ── text shapes ───────────────────────────────────────────────────────
        # background outline words (objectName 'bg-...') sit behind text on purpose: not checked as text
        # decorative marks with no letters/digits (a giant “) are art, not text
        $textShapes = @($shapes | Where-Object { (HasText $_) -and ($_.Name -notlike 'bg-*') -and ($_.TextFrame.TextRange.Text -match '\w') })

        # ── outline box: a stroked rectangle/rounded box (the cheap template look) ──
        foreach ($sh in $shapes) {
            try {
                if ((IsPicture $sh) -or $sh.Type -ne 1) { continue }  # 1 = autoshape
                if ($sh.Line.Visible -ne -1 -or [double]$sh.Line.Weight -le 0) { continue }
                if ([double]$sh.Width -lt 72 -or [double]$sh.Height -lt 36) { continue } # lines, bars, small dots are fine
                $errs += @{ slide=$sIdx; type='outline';
                    detail="shape '$($sh.Name)' is a box with an outline: remove the line (solid fill only) or remove the box" }
            } catch {}
        }

        # ── overflow ─────────────────────────────────────────────────────────
        # TextFrame.TextRange.BoundHeight/BoundWidth are in points and represent
        # the actual bounding box of the rendered text.
        foreach ($sh in $textShapes) {
            try {
                $tr   = $sh.TextFrame.TextRange
                $bH   = [double]$tr.BoundHeight
                $bW   = [double]$tr.BoundWidth
                $shH  = [double]$sh.Height
                $shW  = [double]$sh.Width
                # Allow 2 pt tolerance
                if ($bH -gt ($shH + 2.0)) {
                    $errs += @{ slide=$sIdx; type='overflow';
                        detail="shape '$($sh.Name)' text height $([math]::Round($bH,1))pt > box $([math]::Round($shH,1))pt" }
                }
                if ($bW -gt ($shW + 2.0)) {
                    $errs += @{ slide=$sIdx; type='overflow';
                        detail="shape '$($sh.Name)' text width $([math]::Round($bW,1))pt > box $([math]::Round($shW,1))pt" }
                }
            } catch {}
        }

        # ── margin ────────────────────────────────────────────────────────────
        foreach ($sh in $textShapes) {
            if ((IsFooterLike $sh) -or $sh.Name -in @('!!hdr', '!!pg')) { continue }
            $r = ShapeRect $sh
            if ($r.L -lt $MARGIN_PT -or $r.T -lt $MARGIN_PT -or
                $r.R -gt ($SLIDE_W_PT - $MARGIN_PT) -or $r.B -gt ($SLIDE_H_PT - $MARGIN_PT)) {
                $errs += @{ slide=$sIdx; type='margin';
                    detail="shape '$($sh.Name)' too close to edge [$([math]::Round($r.L,1)),$([math]::Round($r.T,1)),$([math]::Round($r.R,1)),$([math]::Round($r.B,1))] pt" }
            }
        }

        # ── tiny font ─────────────────────────────────────────────────────────
        foreach ($sh in $textShapes) {
            $minPt = MinFontPt $sh
            # short labels (tags, sources, captions: <= 12 words) may be 9-11 pt, like the owner's decks
            $nw = @($sh.TextFrame.TextRange.Text -split '\s+' | Where-Object { $_ -match '\w' }).Count
            $thresh = if ((IsFooterLike $sh) -or $nw -le 12) { $FOOTER_PT } else { $TINY_PT }
            if ($minPt -lt $thresh -and $minPt -lt 9000) {
                $errs += @{ slide=$sIdx; type='tiny';
                    detail="shape '$($sh.Name)' min font $([math]::Round($minPt,1))pt < $thresh pt" }
            }
        }

        # ── overlap ───────────────────────────────────────────────────────────
        $picShapes  = @($shapes | Where-Object { IsPicture $_ })
        $scrimShapes= @($shapes | Where-Object { IsScrim $_ })

        # text on picture without a scrim
        foreach ($ts in $textShapes) {
            $tr = ShapeRect $ts
            foreach ($pic in $picShapes) {
                $pr = ShapeRect $pic
                if (Intersects $tr $pr) {
                    $hasScrim = $false
                    foreach ($sc in $scrimShapes) {
                        $sr = ShapeRect $sc
                        if ((Intersects $tr $sr) -and (Intersects $pr $sr)) { $hasScrim = $true; break }
                    }
                    if (-not $hasScrim) {
                        $errs += @{ slide=$sIdx; type='overlap';
                            detail="text '$($ts.Name)' overlaps picture '$($pic.Name)' without scrim" }
                    }
                }
            }
        }

        # text covered by a filled shape drawn on top of it (a card hiding a subtitle)
        foreach ($ts in $textShapes) {
            $tb = @{ L=[double]$ts.TextFrame.TextRange.BoundLeft; T=[double]$ts.TextFrame.TextRange.BoundTop }
            $tb.R = $tb.L + [double]$ts.TextFrame.TextRange.BoundWidth; $tb.B = $tb.T + [double]$ts.TextFrame.TextRange.BoundHeight
            foreach ($sh in $shapes) {
                try {
                    if ($sh.ZOrderPosition -le $ts.ZOrderPosition -or (IsPicture $sh) -or (HasText $sh)) { continue }
                    if ($sh.Fill.Visible -ne -1 -or [double]$sh.Fill.Transparency -gt 0.5) { continue }
                    if (Intersects $tb (ShapeRect $sh)) {
                        $errs += @{ slide=$sIdx; type='hidden'; detail="text '$($ts.TextFrame.TextRange.Text.Trim().Substring(0, [math]::Min(30, $ts.TextFrame.TextRange.Text.Trim().Length)))' is covered by shape '$($sh.Name)': move the text out of the shape or the shape away" }
                        break
                    }
                } catch {}
            }
        }

        # two text shapes overlapping each other
        for ($i = 0; $i -lt $textShapes.Count; $i++) {
            for ($j = $i+1; $j -lt $textShapes.Count; $j++) {
                $ra = ShapeRect $textShapes[$i]
                $rb = ShapeRect $textShapes[$j]
                if (Intersects $ra $rb) {
                    $in = { param($r, $s) $t = $s.TextFrame.TextRange.Text.Trim(); "'$($t.Substring(0, [math]::Min(30, $t.Length)))' x=$([math]::Round($r.L/72,2)) y=$([math]::Round($r.T/72,2)) w=$([math]::Round(($r.R-$r.L)/72,2)) h=$([math]::Round(($r.B-$r.T)/72,2)) in (real text height $([math]::Round($s.TextFrame.TextRange.BoundHeight/72,2)))" }
                    $errs += @{ slide=$sIdx; type='overlap';
                        detail="text $(& $in $ra $textShapes[$i]) overlaps text $(& $in $rb $textShapes[$j]): move one below the other (gap >= 0.2 in) or shorten" }
                }
            }
        }

        # ── empty ─────────────────────────────────────────────────────────────
        # Heuristic: sum of all shape areas vs slide area.  Only flag content slides.
        if ($textShapes.Count -ge 1) {
            $totalArea = $SLIDE_W_PT * $SLIDE_H_PT
            $covered   = 0.0
            foreach ($sh in $shapes) {
                $r = ShapeRect $sh
                $w = [math]::Max(0.0, [math]::Min($r.R, $SLIDE_W_PT) - [math]::Max($r.L, 0.0))
                $h = [math]::Max(0.0, [math]::Min($r.B, $SLIDE_H_PT) - [math]::Max($r.T, 0.0))
                $covered += $w * $h
            }
            $covered    = [math]::Min($covered, $totalArea)
            $emptyFrac  = 1.0 - ($covered / $totalArea)
            if ($emptyFrac -gt $EMPTY_RATIO) {
                $errs += @{ slide=$sIdx; type='empty';
                    detail="approx $([math]::Round($emptyFrac*100,1))% of slide uncovered" }
            }
        }

        # ── premium look: short text + one big visual per slide ──────────────
        $words = 0; $maxPt = 0.0
        foreach ($sh in $textShapes) {
            if ((IsFooterLike $sh) -or ([double]$sh.Top + [double]$sh.Height -le 43)) { continue } # header/footer strips
            $words += @($sh.TextFrame.TextRange.Text -split '\s+' | Where-Object { $_ -match '\w' }).Count
            try { for ($i = 1; $i -le $sh.TextFrame.TextRange.Runs().Count; $i++) { $pt = [double]$sh.TextFrame.TextRange.Runs($i).Font.Size; if ($pt -gt $maxPt) { $maxPt = $pt } } } catch {}
        }
        if ($words -gt $MAX_WORDS) {
            $errs += @{ slide=$sIdx; type='wordy'; detail="$words words on the slide (max $MAX_WORDS): cut text or split the slide" }
        }
        $bigPic = $false
        foreach ($p in $picShapes) { if (([double]$p.Width * [double]$p.Height) -ge 0.12 * $SLIDE_W_PT * $SLIDE_H_PT) { $bigPic = $true } }
        $hasChart = [bool]($shapes | Where-Object { try { $_.HasChart -eq -1 } catch { $false } })
        if ($bigPic) { $picSlides++ }
        if (-not $bigPic -and -not $hasChart -and $maxPt -lt $GIANT_PT) {
            $errs += @{ slide=$sIdx; type='flat'; detail="no big picture (>=12% of slide), no chart and largest text only $maxPt pt (< $GIANT_PT): add one giant element" }
        }
        # the owner's decks: the title or number is always huge (72-250 pt); timid 36-48 pt titles look like a template
        if ($sIdx -gt 1 -and $maxPt -lt 60) {
            $errs += @{ slide=$sIdx; type='timid'; detail="largest text only $maxPt pt: title 72-100 pt (48-60 if long) or a giant number 150-250 pt (rulebook section 2)" }
        }

        $allErrors += $errs
    }
    $n = $pres.Slides.Count
    if ($n -gt 0 -and $picSlides / $n -lt 0.4) {
        $allErrors += @{ slide=0; type='pictures'; detail="only $picSlides of $n slides have a big picture (need >= 40%)" }
    }
} finally {
    $pres.Close()
    if ($ppt.Presentations.Count -eq 0) { $ppt.Quit() }
    try { [System.Runtime.Interopservices.Marshal]::ReleaseComObject($pres) | Out-Null } catch {}
    try { [System.Runtime.Interopservices.Marshal]::ReleaseComObject($ppt)  | Out-Null } catch {}
    [System.GC]::Collect()
    [System.GC]::WaitForPendingFinalizers()
}

# ── output ────────────────────────────────────────────────────────────────────
if ($allErrors.Count -gt 0) {
    # escape every non-ASCII char: the console code page turned “ into a raw " and broke the JSON
    $json = @($allErrors) | ConvertTo-Json -Depth 3
    [regex]::Replace($json, '[^\x00-\x7F]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
} else {
    Write-Output '[]'
}

exit $allErrors.Count
