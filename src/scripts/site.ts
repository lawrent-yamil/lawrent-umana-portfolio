/** Everything that starts with a page. The live models come later, when their drawing is near. */
import './contact';
import './forecast-chart';
import './models';
import './pages';

// Safari on a phone shows what is pressed only on pages that listen to the finger.
document.addEventListener('touchstart', () => {}, { passive: true });
