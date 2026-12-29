/** The button that copies the email address and the clock of Costa Rica. */

document.addEventListener('click', async ({ target }) => {
  const button = (target as Element).closest<HTMLElement>('[data-copy]');
  if (!button) return;
  await navigator.clipboard.writeText(button.dataset.copy!);
  const [offer, done] = button.children as HTMLCollectionOf<HTMLElement>;
  const say = (copied: boolean) => {
    offer!.hidden = copied;
    done!.hidden = !copied;
  };
  say(true);
  setTimeout(say, 2500, false);
});

class LocalTime extends HTMLElement {
  private timer = 0;

  connectedCallback() {
    this.update();
    this.timer = window.setInterval(this.update, 15_000);
    document.addEventListener('page', this.update);
  }

  disconnectedCallback() {
    clearInterval(this.timer);
    document.removeEventListener('page', this.update);
  }

  private update = () => {
    const { label, locale } = this.dataset;
    const time = new Date().toLocaleTimeString(locale, {
      timeZone: 'America/Costa_Rica',
      hour: 'numeric',
      minute: '2-digit',
    });
    // Spanish times end in "p. m.", which already closes the sentence.
    this.textContent = `${label} ${time.replace(/\.?$/, '.')}`;
  };
}

customElements.define('local-time', LocalTime);
