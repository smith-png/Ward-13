export function renderPhoneBlockPage(container) {
  container.innerHTML = '';

  const page = document.createElement('div');
  page.className =
    'relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#050814] px-6 text-center';

  // Dim, slightly blurred screenshot backdrop with automatic fallback to dark gradient
  const backdropWrap = document.createElement('div');
  backdropWrap.className =
    'pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#141d2e_0%,#090e1a_52%,#04060d_100%)]';

  const img = document.createElement('img');
  img.src = window.location.protocol.startsWith('http')
    ? '/images/ward13-screenshot.jpg'
    : './images/ward13-screenshot.jpg';
  img.alt = '';
  img.decoding = 'async';
  img.className =
    'h-full w-full scale-105 object-cover opacity-30 blur-[3px] brightness-75 transition-opacity duration-300';
  img.addEventListener('error', () => {
    img.remove();
  });
  backdropWrap.appendChild(img);

  // Subtle animated CSS fog layers (lightweight GPU-composited gradients)
  const fogOne = document.createElement('div');
  fogOne.className = 'mob-fog-layer mob-fog-layer-a pointer-events-none absolute inset-[-20%]';
  const fogTwo = document.createElement('div');
  fogTwo.className = 'mob-fog-layer mob-fog-layer-b pointer-events-none absolute inset-[-20%]';

  // Vignette darkening around edges
  const vignette = document.createElement('div');
  vignette.className = 'ward-vignette pointer-events-none absolute inset-0';

  // Only title + one short line
  const content = document.createElement('div');
  content.className = 'relative z-10 flex flex-col items-center gap-5';

  const title = document.createElement('h1');
  title.className =
    'font-horror-title ward-title-glow text-5xl tracking-[0.28em] sm:text-6xl';
  title.textContent = 'Ward 13';

  const subtitle = document.createElement('p');
  subtitle.className =
    'font-horror-ui text-sm tracking-[0.06em] text-slate-300/80 sm:text-base';
  subtitle.textContent = 'Best played on a tablet or desktop.';

  content.append(title, subtitle);
  page.append(backdropWrap, fogOne, fogTwo, vignette, content);
  container.appendChild(page);
}
