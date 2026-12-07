import type { ExtractedPageSignals } from './HtmlExtractor.ts';

export interface HtmlVsDomDiff {
  titleChanged: boolean;
  canonicalChanged: boolean;
  robotsChanged: boolean;
  h1Changed: boolean;
  htmlWordCount: number;
  domWordCount: number;
  jsOnlyInternalLinks: string[];
  diffScore: number;
  criticalJsDependency: boolean;
}

export function compareHtmlVsDom(
  rawSignals: ExtractedPageSignals,
  domSignals: ExtractedPageSignals,
): HtmlVsDomDiff {
  const titleChanged = rawSignals.title.trim() !== domSignals.title.trim();
  const canonicalChanged = rawSignals.canonicalUrl.trim() !== domSignals.canonicalUrl.trim();
  const robotsChanged = rawSignals.metaRobots.trim().toLowerCase() !== domSignals.metaRobots.trim().toLowerCase();
  const h1Changed = JSON.stringify(rawSignals.h1List) !== JSON.stringify(domSignals.h1List);

  const rawLinkSet = new Set(rawSignals.internalLinks);
  const jsOnlyInternalLinks = domSignals.internalLinks.filter((l) => !rawLinkSet.has(l));

  const domWords = domSignals.htmlWordCount;
  const maxWords = Math.max(rawSignals.htmlWordCount, domWords, 1);
  const wordDeltaRatio = Math.abs(domWords - rawSignals.htmlWordCount) / maxWords;

  let penalty = 0;
  if (titleChanged) penalty += 0.25;
  if (canonicalChanged) penalty += 0.35;
  if (robotsChanged) penalty += 0.4;
  if (h1Changed) penalty += 0.25;
  penalty += Math.min(0.4, wordDeltaRatio * 0.4);
  if (jsOnlyInternalLinks.length > 0) penalty += 0.15;

  const diffScore = Math.min(1, Number(penalty.toFixed(4)));
  const criticalJsDependency =
    canonicalChanged ||
    robotsChanged ||
    (rawSignals.htmlWordCount === 0 && domWords > 20) ||
    (rawSignals.h1List.length === 0 && domSignals.h1List.length > 0);

  return {
    titleChanged,
    canonicalChanged,
    robotsChanged,
    h1Changed,
    htmlWordCount: rawSignals.htmlWordCount,
    domWordCount: domWords,
    jsOnlyInternalLinks,
    diffScore,
    criticalJsDependency,
  };
}
