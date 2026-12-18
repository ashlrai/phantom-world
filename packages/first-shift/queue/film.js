// A phone can place the last control at the viewport edge. Preserve native
// disclosure semantics and bring its instructions into view without motion.
for (const help of document.querySelectorAll('.workshop-help')) {
  help.addEventListener('toggle', () => {
    if (help.open) help.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}
