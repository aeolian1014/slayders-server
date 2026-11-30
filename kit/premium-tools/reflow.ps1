param([string]$Deck)
# Layout guard, run by the bot after every build: measures REAL text in PowerPoint, then
#  1) grows a text box to its real text height, 2) pushes a text box down when it collides with a text box above it
#     in the same column (gap 8 pt). Decorative marks (<= 3 chars), header/page (!!hdr, !!pg) and bg-* words are left alone.
# Prints how many boxes it moved. Saves the deck in place.
$ErrorActionPreference = "Stop"
$GAP = 8.0; $BOTTOM = 7.05 * 72  # text must end by 7.05 in (slide is 7.5; no footer strip in the frame)

$ppt = New-Object -ComObject PowerPoint.Application
$pres = $ppt.Presentations.Open((Resolve-Path $Deck).Path, $false, $false, $false)
$moved = 0
try {
    foreach ($slide in $pres.Slides) {
        $boxes = @()
        foreach ($s in $slide.Shapes) {
            # owner: giant background outline words must stay faint so they never mix with the text in front
            if ($s.Name -like 'bg-*') {
                # matched to the owner-approved "IMPORT" slide: neutral grey 1.25 pt line, ~#2E2E2E on a dark base
                try { $f = $s.TextFrame2.TextRange.Font; $f.Line.ForeColor.RGB = 0xF2F2F2; $f.Line.Weight = 1.25; $f.Line.Transparency = 0.84; $f.Fill.Transparency = 1; $moved++ } catch {}
            }
            try {
                if (-not ($s.HasTextFrame -and $s.TextFrame.HasText)) { continue }
                if ($s.Name -in @('!!hdr', '!!pg') -or $s.Name -like 'bg-*') { continue }
                if ($s.TextFrame.TextRange.Text -notmatch '\w') { continue }  # decorative quote marks, dashes
                $tf = $s.TextFrame; $tr = $tf.TextRange
                $bh = [double]$tr.BoundHeight; $pad = [double]$tf.MarginTop + [double]$tf.MarginBottom
                # big display text that wraps ("RAHMA / T", a 3-line title): shrink the font to the designer's box, max -35%
                if ($bh -gt [double]$s.Height + 1 -and [double]$tr.Font.Size -ge 36) {
                    $orig = [double]$tr.Font.Size
                    while ([double]$tr.BoundHeight -gt [double]$s.Height + 1 -and [double]$tr.Font.Size -gt $orig * 0.65) { $tr.Font.Size = [math]::Floor([double]$tr.Font.Size * 0.93) }
                    $bh = [double]$tr.BoundHeight; $moved++
                }
                if ($bh -gt [double]$s.Height + 1) { $s.Height = $bh + $pad + 2; $moved++ }
                elseif ([double]$s.Height -gt $bh + $pad + 10) {
                    # box much taller than its text: shrink it around the text (text stays where it is)
                    $top = [double]$tr.BoundTop - [double]$tf.MarginTop
                    $s.Height = $bh + $pad + 2; $s.Top = $top; $moved++
                }
                $boxes += $s
            } catch {}
        }
        # text hidden under a card/filled shape drawn after it: lift the text to the front so it is never invisible
        foreach ($s in @($boxes)) {
            $tr = $s.TextFrame.TextRange
            foreach ($o in $slide.Shapes) {
                try {
                    if ($o.ZOrderPosition -le $s.ZOrderPosition -or $o.Type -eq 13 -or ($o.HasTextFrame -and $o.TextFrame.HasText)) { continue }
                    if ($o.Fill.Visible -ne -1 -or [double]$o.Fill.Transparency -gt 0.5) { continue }
                    if ($tr.BoundLeft -lt $o.Left + $o.Width -and $tr.BoundLeft + $tr.BoundWidth -gt $o.Left -and $tr.BoundTop -lt $o.Top + $o.Height -and $tr.BoundTop + $tr.BoundHeight -gt $o.Top) {
                        # only bring it forward: moving it (tried) threw titles to the bottom of card-heavy slides
                        $s.ZOrder(0); $moved++; break  # 0 = msoBringToFront
                    }
                } catch {}
            }
        }
        # text that lives inside a card/panel (a filled shape smaller than half the slide) belongs to that card's own
        # layout: pushing it out of the card emptied the cards (icon-nav, brand-light decks). Leave it where it is.
        $cards = @($slide.Shapes | Where-Object { try { $_.Type -eq 1 -and -not ($_.HasTextFrame -and $_.TextFrame.HasText) -and $_.Fill.Visible -eq -1 -and
            [double]$_.Width * [double]$_.Height -lt 0.5 * 960 * 540 -and [double]$_.Width -gt 72 -and [double]$_.Height -gt 50 } catch { $false } })
        $boxes = @($boxes | Where-Object { $b = $_; $cx = $b.Left + $b.Width / 2; $cy = $b.Top + [math]::Min($b.Height, 40) / 2
            -not ($cards | Where-Object { $cx -gt $_.Left -and $cx -lt $_.Left + $_.Width -and $cy -gt $_.Top -and $cy -lt $_.Top + $_.Height }) })
        # small un-stacking only: when the letters of two text boxes in one column really touch, nudge the lower one down
        # (max 1 in from where the designer put it, never past the bottom). Bigger re-layouts (tried: column re-stacking,
        # font shrinking) threw titles to the bottom of slides - bigger problems go back to the AI fixer instead.
        $same = { param($a, $b) ([math]::Min($a.Left + $a.Width, $b.Left + $b.Width) - [math]::Max($a.Left, $b.Left)) -ge 0.3 * [math]::Min($a.Width, $b.Width) }
        $orig = @{}; foreach ($b in $boxes) { $orig[$b] = [double]$b.Top }
        $sorted = @($boxes | Sort-Object { [double]$_.Top })
        for ($i = 0; $i -lt $sorted.Count; $i++) {
            for ($j = $i + 1; $j -lt $sorted.Count; $j++) {
                $a = $sorted[$i]; $b = $sorted[$j]
                if (-not (& $same $a $b)) { continue }
                $aBottom = [double]$a.TextFrame.TextRange.BoundTop + [double]$a.TextFrame.TextRange.BoundHeight
                $bTextTop = [double]$b.TextFrame.TextRange.BoundTop
                if ($bTextTop -ge $aBottom + 2 -or $bTextTop -lt [double]$a.TextFrame.TextRange.BoundTop) { continue }
                $newTop = [double]$b.Top + ($aBottom + $GAP - $bTextTop)
                if ($newTop - $orig[$b] -gt 72 -or $newTop + [double]$b.Height -gt $BOTTOM) { continue }  # too far: fixer's job
                $b.Top = $newTop; $moved++
            }
        }
    }
    $pres.Save()
} finally {
    $pres.Close()
    if ($ppt.Presentations.Count -eq 0) { $ppt.Quit() }
}
"reflow: $moved change(s)"
