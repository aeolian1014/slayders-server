const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

// Common dummy phrases in free-powerpoint-templates-design.com
const DUMMY_PATTERNS = [
  /http[s]?:\/\/[^\s<"']+/gi,
  /www\.[^\s<"']+/gi,
  /free-powerpoint-templates-design\.com/gi,
  /Free\s*PPT\s*Templates/gi,
  /Get a modern PowerPoint\s*Presentation[^\n<"]*/gi,
  /Easy to change colors,\s*photos and Text[^\n<"]*/gi,
  /You can simply impress your audience[^\n<"]*/gi,
  /I hope and I believe that this Template[^\n<"]*/gi,
  /Insert the Subtitle of Your Presentation/gi,
  /Insert\s*the\s*Subtitle/gi,
  /Insert\s*the\s*Title/gi,
  /Your\s*Text\s*Here/gi,
  /Content\s*Here/gi,
  /Contents\s*Here/gi,
  /Contents_Here/gi,
  /Contents\s*Title/gi,
  /Lorem\s*ipsum[^\n<"]*/gi,
  /CU USU AGAM[^\n<"]*/gi,
  /ALLPPT\s*Layout/gi,
  /Simple\s*Portfolio\s*Presentation/gi,
  /Simple\s*Portfolio/gi,
  /Portfolio\s*Presentation\s*Designed/gi,
  /Portfolio\s*Presentation/gi,
  /We Create\s*(Quality\s*)?Professional\s*Presentation[^\n<"]*/gi,
  /Awesome\s*Slide/gi,
  /Awesome\s*PowerPoint/gi,
  /Column\s*Style/gi,
  /Columns\s*Style/gi,
  /Infographic\s*Style/gi,
  /Timeline\s*Style/gi,
  /Our Team\s*Style/gi,
  /NetBook\s*Style/gi,
  /Simple\s*Desktop\s*Style/gi,
  /Modern\s*PowerPoint\s*Presentation/gi,
  /Professional\s*Presentation/gi,
  /Fully Editable Icon Sets[^\n<"]*/gi,
  /Fully Editable Shapes[^\n<"]*/gi,
  /EASY TO CHANGE COLORS[^\n<"]*/gi,
  /Add\s*Text/gi,
  /Add\s*Skills/gi,
  /Work\s*Experience/gi,
  /MEMBER\s*NAME/gi,
  /MEMBER/gi,
  /NAME/gi,
  /Example\s*Text[^\n<"]*/gi,
  /ALLPPT(\s*Layout)?/gi,
  /Clean\s*Text\s*Slide[^\n<"]*/gi,
  /\bClean\b/gi,
  /\bText\s*Slide\b/gi,
  /\bLayout\b/gi,
  /\bSTART\b/gi,
  /\bYour\b/gi,
  /for your Presentation/gi,
  /Simple\s*PowerPoint\s*Presentation/gi,
  /AWESOME\s*(POWERPOINT|PRESENTATION|SLIDE)?/gi,
  /\bPRESENTATION\b/gi,
  /Portfolio\s*(Presentation)?/gi,
  /Modern\s*Portfolio\s*Designed/gi,
  /Text\s*here/gi,
  /\bFree\b/gi
];

function isDummyText(str) {
  if (!str) return false;
  const t = str.trim();
  if (!t) return false;
  for (const rx of DUMMY_PATTERNS) {
    rx.lastIndex = 0;
    if (rx.test(t)) return true;
  }
  return false;
}

/**
 * Analyzes a slide's XML and extracts:
 * - isIconSlide: true if it's an icon sheet
 * - isThankSlide: true if it's thank you / end slide
 * - isAgendaSlide: true if it's agenda / contents
 * - isCoverSlide: true if it's slide 0 / cover
 * - score: how good this slide is for holding content (number of text placeholders)
 */
function analyzeSlide(xmlText, index) {
  const isIcon = /Icon Sets|Icons:|Fully Editable Icon|Fully Editable Shapes/i.test(xmlText);
  const isThank = /THANK YOU|Thank You|Questions\?|The End/i.test(xmlText) && !isIcon;
  const isAgenda = /Agenda Style|Agenda|Table of Contents|Contents Title/i.test(xmlText) && !isIcon && index < 4;
  
  // Count text shapes
  const txMatches = [...xmlText.matchAll(/<a:t[^>]*>([^<]+)<\/a:t>/g)].map(m => m[1].trim()).filter(Boolean);
  const dummyCount = txMatches.filter(t => isDummyText(t)).length;
  
  return {
    index,
    isIcon,
    isThank,
    isAgenda,
    totalTexts: txMatches.length,
    dummyCount,
    // Content richness: slides with 3 to 15 text elements are ideal content slides
    score: (txMatches.length >= 3 && txMatches.length <= 25 && !isIcon && !isThank && !isAgenda) ? txMatches.length : 0
  };
}

module.exports = { DUMMY_PATTERNS, isDummyText, analyzeSlide };
