// Keep the native modal and its focus trap until the visible exit has finished.
function closeDetailDialog(dialog) {
  if (!dialog.open) return;
  if (!dialog.getAnimations || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    dialog.close();
    return;
  }
  if (dialog.hasAttribute('data-closing')) return;
  dialog.setAttribute('data-closing', '');
  const motion = dialog.getAnimations().filter(animation =>
    animation.transitionProperty === 'opacity' || animation.transitionProperty === 'transform'
  );
  if (!motion.length) { dialog.close(); return; }
  Promise.allSettled(motion.map(animation => animation.finished)).then(() => {
    if (dialog.open && dialog.isConnected) dialog.close();
  });
}

function showDetailDialog(dialog) {
  dialog.oncancel = event => {
    event.preventDefault();
    closeDetailDialog(dialog);
  };
  dialog.showModal();
}
