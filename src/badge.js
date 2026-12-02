// The preview injects its own "Made with FreeMilk" badge into this page.
//
// The badge is not part of the project and it sits over the bottom right
// corner, on top of the hotbar, the toasts and the splash text. Stylesheet
// alone does not settle it: styles/main.css hides the `freemilk-badge` element
// by name and that rule is served, yet Safari still shows the badge, because
// the node carries settings of its own that a rule in a sheet does not beat.
// So the badge is taken out of the document instead of hidden — it cannot be
// displayed once it is no longer in the page.

/// What the preview names what it injects: the element, its classes, its id,
/// and the link back to the preview's own site.
const FOREIGN = /freemilk|made.?with/i;

/// The page's own elements, which are never taken out.
const OURS = new Set(['stage', 'hud']);

/// Scripts and styles have to stay: removing one before it has run would
/// break the page, and neither of them paints anything anyway.
const HARMLESS = new Set(['script', 'style', 'link', 'meta', 'title']);

function isBadge(node) {
  if (!(node instanceof Element)) return false;
  if (OURS.has(node.id)) return false;
  if (HARMLESS.has(node.localName)) return false;

  return (
    FOREIGN.test(node.localName) ||
    FOREIGN.test(node.id) ||
    FOREIGN.test(node.getAttribute('class') || '') ||
    (node.getAttribute('href') || '').includes('freemilk')
  );
}

/// Takes the badge out if `node` is one, or the wrapper around one.
///
/// The badge arrives as a single element, sometimes inside a node the preview
/// added to <body> first, so an added node that is not the game's own is
/// searched all the way down — once, when it is added, rather than over the
/// whole document on every change.
function sweep(node) {
  if (!(node instanceof Element)) return;

  if (isBadge(node)) {
    node.remove();
    return;
  }
  if (OURS.has(node.id)) return;

  for (const found of node.querySelectorAll('*')) {
    if (isBadge(found)) found.remove();
  }
}

// Whatever was injected before the module graph ran: the page holds nothing
// but the stage and the HUD at this point, so this costs one walk.
sweep(document.body);

// The preview adds the badge after the page has loaded, and again after a
// return from the back/forward cache, so the document is watched from here on
// rather than swept once.
new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) sweep(node);
  }
}).observe(document.body, { childList: true, subtree: true });
