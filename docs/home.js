(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tabs = [...document.querySelectorAll('.cap-tab')];
  function activate(tab) {
    for (const item of tabs) {
      const selected = item === tab;
      item.classList.toggle('active', selected);
      item.tabIndex = selected ? 0 : -1;
      item.setAttribute('aria-selected', String(selected));
      document.getElementById(item.dataset.panel).classList.toggle('active', selected);
    }
  }

  tabs.forEach((tab, index) => {
    const panel = document.getElementById(tab.dataset.panel);
    tab.id = panel.id + '-tab';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
    tab.onclick = () => activate(tab);
    tab.onkeydown = event => {
      let next;
      switch (event.key) {
        case 'ArrowUp': next = (index + tabs.length - 1) % tabs.length; break;
        case 'ArrowDown': next = (index + 1) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    };
  });
  activate(tabs[0]);

  var slides = document.querySelectorAll('.theater-slide');
  var chapters = document.querySelectorAll('.theater-chapter');
  var dots = document.querySelectorAll('.theater-dot');
  var stage = document.getElementById('theaterStage');
  var pinned = window.matchMedia('(min-width: 981px) and (min-height: 560px)');
  var activeScene = -1;

  function setScene(index) {
    if (index === activeScene) return;
    activeScene = index;
    slides.forEach(function (s, i) { s.classList.toggle('active', i === index); });
    chapters.forEach(function (c, i) { c.classList.toggle('active', i === index); });
    dots.forEach(function (d, i) {
      d.classList.toggle('active', i === index);
      d.setAttribute('aria-pressed', String(i === index));
    });
  }

  // The same links sit next to their descriptions on small screens.
  function layoutScenes() {
    stage.closest('.theater-grid').classList.toggle('is-pinned', pinned.matches);
    slides.forEach(function (slide, index) {
      if (pinned.matches) stage.appendChild(slide);
      else chapters[index].prepend(slide);
    });
    updateOnScroll();
  }

  dots.forEach(function (dot) {
    dot.addEventListener('click', function () {
      var idx = parseInt(dot.getAttribute('data-jump'), 10);
      var targetChapter = document.getElementById('scene-' + idx);
      if (targetChapter) targetChapter.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'center' });
    });
  });

  // Scroll-triggered reveal animations
  var animatedNodes = document.querySelectorAll('.reveal, .stagger');
  if (!motion.matches && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0, rootMargin: '0px 0px -48px 0px' });
    animatedNodes.forEach(function (el) { observer.observe(el); });
  } else {
    animatedNodes.forEach(function (el) { el.classList.add('is-visible'); });
  }

  var progressEl = document.getElementById('scrollProgress');
  var heroHead = document.getElementById('heroHead');
  var badges = document.querySelectorAll('.float-badge');
  var backTop = document.getElementById('backTop');
  var ticking = false;

  function updateOnScroll() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset || 0;
    var docH = document.documentElement.scrollHeight - window.innerHeight;
    if (progressEl && docH > 0) {
      progressEl.style.transform = 'scaleX(' + Math.min(1, Math.max(0, y / docH)) + ')';
    }
    backTop.classList.toggle('visible', y > 420);
    backTop.inert = y <= 420;

    if (!motion.matches && window.innerWidth > 980) {
      if (heroHead) {
        var p = Math.min(1, Math.max(0, y / 420));
        heroHead.style.opacity = (1 - p * 0.96).toFixed(3);
        heroHead.style.transform = 'scale(' + (1 - p * 0.085).toFixed(4) + ')';
        heroHead.style.pointerEvents = p > 0.72 ? 'none' : '';
      }
      badges.forEach(function (b) {
        var speed = parseFloat(b.getAttribute('data-speed') || '0');
        b.style.setProperty('--py', (y * speed).toFixed(1) + 'px');
      });
    } else if (heroHead) {
      heroHead.style.opacity = '';
      heroHead.style.transform = '';
      heroHead.style.pointerEvents = '';
    }

    // Update active sticky theater slide based on viewport midpoint
    if (pinned.matches) {
      var mid = window.innerHeight * 0.48;
      var bestIdx = activeScene;
      var bestDist = Infinity;
      chapters.forEach(function (ch, idx) {
        var r = ch.getBoundingClientRect();
        var center = r.top + r.height / 2;
        var dist = Math.abs(center - mid);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      setScene(bestIdx);
    }
  }

  window.addEventListener('scroll', function () {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateOnScroll);
    }
  }, { passive: true });
  motion.addEventListener('change', updateOnScroll);
  window.addEventListener('yori:langchange', updateOnScroll);
  window.addEventListener('resize', updateOnScroll, { passive: true });
  pinned.addEventListener('change', layoutScenes);
  layoutScenes();

  backTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: motion.matches ? 'instant' : 'smooth' }); });
})();
