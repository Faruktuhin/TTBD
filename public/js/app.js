let cmsData = null;
let currentLanguage = 'en';
let activeTheme = 'corporate';
let animationFrameId = null;
let heroSlideshowInterval = null;

// HTML Escaping helper to mitigate XSS
function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

// URL Sanitization helper to neutralize malicious protocols
function sanitizeURL(url) {
  if (!url) return '#';
  const trimmed = url.trim();
  // Safe protocols allowed: http/https, mailto, tel, anchor link, root-relative paths, and data URLs
  if (/^(https?:\/\/|mailto:|tel:|#|\/|data:image\/)/i.test(trimmed)) {
    return trimmed;
  }
  return '#';
}

// Icons mapping helper
const SVGIcons = {
  layers: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`,
  shield: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`,
  'check-circle': `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`,
  truck: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>`,
  linkedin: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect x="2" y="9" width="4" height="12"></rect><circle cx="4" cy="4" r="2"></circle></svg>`,
  email: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`
};

document.addEventListener('DOMContentLoaded', () => {
  // Safety timeout: ensure preloader never blocks the user longer than 1.8s
  setTimeout(hideLoader, 1800);
  initApp();
  setupEventListeners();
  trackVisit();
});

// Lightweight privacy-safe visitor telemetry
function trackVisit() {
  try {
    const payload = JSON.stringify({
      path: window.location.pathname || '/',
      referrer: document.referrer || '',
      width: window.innerWidth || 1024
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/track', payload);
    } else {
      fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    }
  } catch (e) {}
}

// Load configuration and bootstrap UI
async function initApp() {
  try {
    const response = await fetch('/api/content');
    if (!response.ok) throw new Error('Failed to load site configurations');
    cmsData = await response.json();
    
    if (cmsData) {
      currentLanguage = localStorage.getItem('togatex_lang') || cmsData.activeLanguage || 'en';
      activeTheme = cmsData.activeTheme || 'corporate';
      
      applyTheme(activeTheme);
      applySEOMetadata();
      applyFavicon();
      renderLanguageOptions();
      renderPageContent();
      applyPageLayout();
      
      // Start or stop dynamic canvas backgrounds
      handleCanvasBackground(activeTheme);
      
      // Setup animations
      if (cmsData.interactivity && cmsData.interactivity.scrollAnimations) {
        setupScrollReveal();
      }
    }
  } catch (err) {
    console.error('Initialization error:', err);
    showToast('Failed to load page content from server.', true);
  } finally {
    hideLoader();
  }
}

// Fade out and remove the page preloader once hydrations are done
function hideLoader() {
  const loader = document.getElementById('page-preloader');
  if (loader) {
    loader.classList.add('fade-out');
    // Remove the element completely after the transition ends (400ms transition time)
    setTimeout(() => {
      loader.remove();
    }, 500);
  }
}

// Event bindings
function setupEventListeners() {
  setupPortfolioLightbox();

  // Sticky header scroll listener
  const header = document.getElementById('site-header');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
    
    // Parallax hero background movement
    if (cmsData && cmsData.interactivity && cmsData.interactivity.parallaxEnabled && activeTheme !== 'minimalist') {
      const hero = document.getElementById('hero');
      const scrolled = window.pageYOffset;
      const overlay = document.getElementById('hero-overlay');
      if (overlay) {
        overlay.style.transform = `translateY(${scrolled * 0.4}px)`;
      }
    }
  });

  // Mobile navigation trigger
  const mobileToggle = document.getElementById('mobile-toggle');
  const navMenu = document.getElementById('nav-menu');
  mobileToggle.addEventListener('click', () => {
    mobileToggle.classList.toggle('active');
    navMenu.classList.toggle('active');
  });

  // Close mobile nav when clicking a link
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
      mobileToggle.classList.remove('active');
      navMenu.classList.remove('active');
    });
  });

  // Language switcher selection
  const langSelect = document.getElementById('lang-selector');
  langSelect.addEventListener('change', (e) => {
    currentLanguage = e.target.value;
    localStorage.setItem('togatex_lang', currentLanguage);
    
    applyTheme(activeTheme);
    renderPageContent();
    applyPageLayout();
    
    // Re-initialize scroll animations on the new language blocks
    if (cmsData && cmsData.interactivity && cmsData.interactivity.scrollAnimations) {
      setupScrollReveal();
    }
  });

  // Form submit handler
  const contactForm = document.getElementById('contact-form');
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = document.getElementById('form-name').value;
    const email = document.getElementById('form-email').value;
    const subject = document.getElementById('form-subject').value;
    const message = document.getElementById('form-message').value;
    
    const contactSection = (cmsData && cmsData.content[currentLanguage] && cmsData.content[currentLanguage].contactSection) || {};
    const msgSending = contactSection.msgSending || 'Sending Inquiry...';
    const msgSuccess = contactSection.msgSuccess || 'Your inquiry has been sent successfully!';
    const msgError = contactSection.msgError || 'Failed to send message. Please try again.';
    const msgNetworkError = contactSection.msgNetworkError || 'Network error. Please check your internet connection.';

    const submitBtn = document.getElementById('btn-submit');
    const originalText = submitBtn.innerText;
    submitBtn.innerText = msgSending;
    submitBtn.disabled = true;

    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message })
      });
      
      const resData = await response.json();
      if (response.ok && resData.success) {
        showToast(msgSuccess);
        contactForm.reset();
      } else {
        throw new Error(resData.error || 'Server error');
      }
    } catch (err) {
      let errorMsg = err.message;
      if (errorMsg === 'Server error' || errorMsg === 'Failed to save submission') {
        errorMsg = msgError;
      } else if (errorMsg.includes('Failed to fetch')) {
        errorMsg = msgNetworkError;
      } else {
        errorMsg = msgError;
      }
      showToast(errorMsg, true);
    } finally {
      submitBtn.innerText = originalText;
      submitBtn.disabled = false;
    }
  });
}

// Apply Selected Style System
function applyTheme(themeName) {
  document.body.className = '';
  document.body.classList.add(`theme-${themeName}`);
  
  const themeVars = cmsData.themeSettings[themeName];
  if (themeVars) {
    const root = document.documentElement;
    // Set colors
    Object.keys(themeVars.colors).forEach(key => {
      root.style.setProperty(`--${key}`, themeVars.colors[key]);
    });
    // Set typography
    Object.keys(themeVars.typography).forEach(key => {
      root.style.setProperty(`--font-${key.replace('Font', '')}`, themeVars.typography[key]);
    });
    // Set UI borders/shadows
    Object.keys(themeVars.ui).forEach(key => {
      if (key === 'borderRadius') {
        root.style.setProperty('--radius', themeVars.ui[key]);
      } else if (key === 'borderWeight') {
        root.style.setProperty('--border-wt', themeVars.ui[key]);
      } else if (key === 'shadow') {
        root.style.setProperty('--shadow', themeVars.ui[key]);
      }
    });
  }
}

// Setup Meta Details
function applySEOMetadata() {
  if (cmsData.seo) {
    document.getElementById('seo-title').innerText = cmsData.seo.metaTitle;
    document.getElementById('seo-desc').setAttribute('content', cmsData.seo.metaDescription);
    document.getElementById('seo-keywords').setAttribute('content', cmsData.seo.metaKeywords);
  }
}

// Populate languages drop box
function renderLanguageOptions() {
  const select = document.getElementById('lang-selector');
  select.innerHTML = '';
  if (cmsData.languages) {
    cmsData.languages.forEach(l => {
      const opt = document.createElement('option');
      opt.value = l.code;
      opt.innerText = l.name.toUpperCase();
      if (l.code === currentLanguage) opt.selected = true;
      select.appendChild(opt);
    });
  }
}

// Build UI blocks based on selected language
function renderPageContent() {
  const langData = cmsData.content[currentLanguage] || cmsData.content['en'];
  if (!langData) return;

  // Dynamic Logo Rendering (Header & Footer)
  const headerLogoText = document.getElementById('header-logo-text');
  const headerLogoImg = document.getElementById('header-logo-img');
  const footerLogoText = document.getElementById('footer-logo-text');
  const footerLogoImg = document.getElementById('footer-logo-img');

  if (langData.header.logoType === 'image' && langData.header.logoImg) {
    if (headerLogoText) headerLogoText.style.display = 'none';
    if (headerLogoImg) {
      headerLogoImg.src = sanitizeURL(langData.header.logoImg);
      headerLogoImg.alt = escapeHTML(langData.header.logoText || 'Logo');
      headerLogoImg.style.maxHeight = (langData.header.logoHeight || '45') + 'px';
      headerLogoImg.style.display = 'inline-block';
    }
    if (footerLogoText) footerLogoText.style.display = 'none';
    if (footerLogoImg) {
      footerLogoImg.src = sanitizeURL(langData.header.logoImg);
      footerLogoImg.alt = escapeHTML(langData.header.logoText || 'Logo');
      footerLogoImg.style.maxHeight = (langData.header.logoHeight || '45') + 'px';
      footerLogoImg.style.display = 'inline-block';
    }
  } else {
    if (headerLogoImg) headerLogoImg.style.display = 'none';
    if (headerLogoText) {
      headerLogoText.innerText = langData.header.logoText;
      headerLogoText.style.display = 'inline-block';
    }
    if (footerLogoImg) footerLogoImg.style.display = 'none';
    if (footerLogoText) {
      footerLogoText.innerText = langData.header.logoText;
      footerLogoText.style.display = 'inline-block';
    }
  }

  // Header Nav Texts & Targets
  const navHome = document.getElementById('nav-home');
  navHome.innerText = langData.header.navHome;
  navHome.href = sanitizeURL(langData.header.navHomeLink || '#hero');

  const navServices = document.getElementById('nav-services');
  navServices.innerText = langData.header.navServices;
  navServices.href = sanitizeURL(langData.header.navServicesLink || '#services');

  const navAbout = document.getElementById('nav-about');
  navAbout.innerText = langData.header.navAbout;
  navAbout.href = sanitizeURL(langData.header.navAboutLink || '#about');

  const navPortfolio = document.getElementById('nav-portfolio');
  navPortfolio.innerText = langData.header.navPortfolio;
  navPortfolio.href = sanitizeURL(langData.header.navPortfolioLink || '#portfolio');

  const navContact = document.getElementById('nav-contact');
  navContact.innerText = langData.header.navContact;
  navContact.href = sanitizeURL(langData.header.navContactLink || '#contact');

  document.getElementById('nav-admin').innerText = langData.header.navAdmin;

  // Hero Section
  const headlineEl = document.getElementById('hero-headline');
  const subtextEl = document.getElementById('hero-subtext');
  
  if (headlineEl) {
    headlineEl.innerText = langData.hero.headline;
    headlineEl.style.fontSize = `${langData.hero.titleFontSize || (activeTheme === 'tech' ? '4.0' : '3.5')}rem`;
  }
  
  if (subtextEl) {
    subtextEl.innerText = langData.hero.subtext;
    subtextEl.style.fontSize = `${langData.hero.subtextFontSize || '1.25'}rem`;
  }
  
  document.getElementById('hero-cta-text').innerText = langData.hero.ctaText;
  
  // Set hero overlay opacity
  const overlay = document.getElementById('hero-overlay');
  if (overlay) {
    overlay.style.opacity = langData.hero.backgroundOverlay || 0.5;
  }
  
  // Hero Background Visuals (Solid vs Gradient vs Image vs Canvas)
  const mediaContainer = document.getElementById('hero-media-container');
  mediaContainer.innerHTML = '';
  const canvasElement = document.getElementById('hero-canvas');
  canvasElement.style.display = 'none';

  if (heroSlideshowInterval) {
    clearInterval(heroSlideshowInterval);
    heroSlideshowInterval = null;
  }

  if (langData.hero.backgroundType === 'image') {
    const images = langData.hero.backgroundImages || [];
    if (images.length === 0 && langData.hero.backgroundSrc) {
      images.push(langData.hero.backgroundSrc);
    }
    
    if (images.length > 1) {
      // Slideshow mode
      images.forEach((src, idx) => {
        const bgImg = document.createElement('img');
        bgImg.src = src;
        bgImg.className = `hero-slide ${idx === 0 ? 'active' : ''}`;
        bgImg.alt = `Hero Slide ${idx + 1}`;
        mediaContainer.appendChild(bgImg);
      });
      
      // Start slideshow interval
      startHeroSlideshow();
    } else if (images.length === 1) {
      // Single image mode
      const bgImg = document.createElement('img');
      bgImg.src = images[0];
      bgImg.className = 'hero-bg-media';
      bgImg.alt = 'Hero Background';
      mediaContainer.appendChild(bgImg);
    }
  } else if (langData.hero.backgroundType === 'canvas' || activeTheme === 'tech') {
    canvasElement.style.display = 'block';
  } else if (langData.hero.backgroundType === 'solid') {
    mediaContainer.style.backgroundColor = langData.hero.backgroundSrc || 'var(--primary)';
  } else {
    // Default gradient background loaded by CSS themes
  }

  // Services Section Title & List
  document.getElementById('services-title').innerText = langData.servicesSection.title;
  document.getElementById('services-subtitle').innerText = langData.servicesSection.subtitle;

  const servicesContainer = document.getElementById('services-container');
  servicesContainer.innerHTML = '';
  if (langData.services) {
    langData.services.forEach(serv => {
      const iconMarkup = SVGIcons[serv.icon] || SVGIcons['layers'];
      
      const card = document.createElement('div');
      card.className = 'service-card scroll-reveal';
      card.innerHTML = `
        <div class="service-icon-wrapper">
          ${iconMarkup}
        </div>
        <h3>${escapeHTML(serv.title)}</h3>
        <p>${escapeHTML(serv.description)}</p>
      `;
      servicesContainer.appendChild(card);
    });
  }

  // About Section
  document.getElementById('about-title').innerText = langData.aboutSection.title;
  document.getElementById('about-subtitle').innerText = langData.aboutSection.subtitle;
  document.getElementById('about-story-title').innerText = langData.aboutSection.storyTitle;
  document.getElementById('about-story-content').innerText = langData.aboutSection.storyContent;
  
  const aboutImg = document.getElementById('about-image');
  if (langData.aboutSection.aboutImage) {
    aboutImg.src = langData.aboutSection.aboutImage;
  }

  // Stats Counters
  const statsContainer = document.getElementById('stats-container');
  statsContainer.innerHTML = '';
  if (langData.stats) {
    langData.stats.forEach(st => {
      const item = document.createElement('div');
      item.className = 'stat-item';
      item.innerHTML = `
        <div class="stat-value" data-target="${escapeHTML(st.value)}">0</div>
        <div class="stat-label">${escapeHTML(st.label)}</div>
      `;
      statsContainer.appendChild(item);
    });
    setupStatsObserver();
  }

  // Team Section
  document.getElementById('team-title').innerText = langData.teamSection.title;
  document.getElementById('team-subtitle').innerText = langData.teamSection.subtitle;
  
  const teamContainer = document.getElementById('team-container');
  teamContainer.innerHTML = '';
  if (langData.team) {
    langData.team.forEach(t => {
      const card = document.createElement('div');
      card.className = 'team-card scroll-reveal';
      card.innerHTML = `
        <div class="team-image">
          <img src="${sanitizeURL(t.image)}" alt="${escapeHTML(t.name)}" width="400" height="450" loading="lazy" decoding="async" onerror="this.src='https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=400'">
        </div>
        <div class="team-info">
          <h4 class="team-name">${escapeHTML(t.name)}</h4>
          <div class="team-role">${escapeHTML(t.role)}</div>
          <div class="team-socials">
            <a href="${sanitizeURL(t.linkedin)}" target="_blank" class="team-social-link" aria-label="LinkedIn">
              ${SVGIcons.linkedin}
            </a>
            <a href="mailto:${escapeHTML(t.email)}" class="team-social-link" aria-label="Email">
              ${SVGIcons.email}
            </a>
          </div>
        </div>
      `;
      teamContainer.appendChild(card);
    });
  }

  // Portfolio Section Title, Filters & Items
  document.getElementById('portfolio-title').innerText = langData.portfolioSection.title;
  document.getElementById('portfolio-subtitle').innerText = langData.portfolioSection.subtitle;

  // Render Filter buttons
  const filtersContainer = document.getElementById('portfolio-filters');
  filtersContainer.innerHTML = '';
  if (langData.portfolioCategories) {
    langData.portfolioCategories.forEach((cat, idx) => {
      const btn = document.createElement('button');
      btn.className = `filter-btn ${idx === 0 ? 'active' : ''}`;
      btn.innerText = cat;
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filterPortfolio(cat, idx);
      });
      filtersContainer.appendChild(btn);
    });
  }

  // Render Portfolio items grid
  renderPortfolioGrid(langData.portfolio);

  // Buyers / Partners Section
  if (langData.buyersSection) {
    const buyersTitle = document.getElementById('buyers-title');
    const buyersSubtitle = document.getElementById('buyers-subtitle');
    if (buyersTitle) buyersTitle.innerText = langData.buyersSection.title || '';
    if (buyersSubtitle) buyersSubtitle.innerText = langData.buyersSection.subtitle || '';
  }
  
  const marquee1 = document.getElementById('buyers-marquee-1');
  const marquee2 = document.getElementById('buyers-marquee-2');
  if (marquee1 && marquee2) {
    marquee1.innerHTML = '';
    marquee2.innerHTML = '';
    
    if (langData.buyers && langData.buyers.length > 0) {
      langData.buyers.forEach(buyer => {
        const createItem = () => {
          const item = document.createElement('div');
          item.className = 'marquee-item';
          const img = document.createElement('img');
          img.src = sanitizeURL(buyer.image || '/uploads/placeholder.jpg');
          img.alt = escapeHTML(buyer.name || '');
          img.title = escapeHTML(buyer.name || '');
          img.onerror = function() { this.src = 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=200'; };
          item.appendChild(img);
          return item;
        };
        
        marquee1.appendChild(createItem());
        marquee2.appendChild(createItem());
      });
    }
  }

  // Contact Section Texts
  document.getElementById('contact-title').innerText = langData.contactSection.title;
  document.getElementById('contact-subtitle').innerText = langData.contactSection.subtitle;
  document.getElementById('contact-address-title').innerText = langData.contactSection.addressText;
  document.getElementById('contact-address-detail').innerText = langData.contactSection.addressDetail;
  document.getElementById('contact-phone-title').innerText = langData.contactSection.phoneText;
  document.getElementById('contact-phone-detail').innerText = langData.contactSection.phoneDetail;
  document.getElementById('contact-email-title').innerText = langData.contactSection.emailText;
  document.getElementById('contact-email-detail').innerText = langData.contactSection.emailDetail;

  // Contact Form Labels and Button
  document.getElementById('label-name').innerText = langData.contactSection.formName;
  document.getElementById('label-email').innerText = langData.contactSection.formEmail;
  document.getElementById('label-subject').innerText = langData.contactSection.formSubject;
  document.getElementById('label-message').innerText = langData.contactSection.formMessage;
  document.getElementById('btn-submit').innerText = langData.contactSection.formSubmit;

  // Footer Details & Targets
  const footHome = document.getElementById('foot-home');
  footHome.innerText = langData.header.navHome;
  footHome.href = sanitizeURL(langData.header.navHomeLink || '#hero');

  const footServices = document.getElementById('foot-services');
  footServices.innerText = langData.header.navServices;
  footServices.href = sanitizeURL(langData.header.navServicesLink || '#services');

  const footAbout = document.getElementById('foot-about');
  footAbout.innerText = langData.header.navAbout;
  footAbout.href = sanitizeURL(langData.header.navAboutLink || '#about');

  const footPortfolio = document.getElementById('foot-portfolio');
  footPortfolio.innerText = langData.header.navPortfolio;
  footPortfolio.href = sanitizeURL(langData.header.navPortfolioLink || '#portfolio');

  const footContact = document.getElementById('foot-contact');
  footContact.innerText = langData.header.navContact;
  footContact.href = sanitizeURL(langData.header.navContactLink || '#contact');
  
  document.getElementById('footer-site-name').innerText = langData.header.logoText;
  document.getElementById('footer-rights').innerText = langData.footer.rights;
  document.getElementById('footer-admin-btn').innerText = langData.footer.adminLinkText;
  document.getElementById('footer-year').innerText = new Date().getFullYear();
  applyFavicon();
}

function normalizePublicItemKey(name) {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function getPublicItemName(item) {
  if (item && item.itemName && item.itemName.trim()) {
    return item.itemName.trim();
  }
  const rawTitle = (item && item.title ? item.title : '').trim();
  const stripped = rawTitle.replace(/^(men['’]?\s*s|mens|ladies|lady|women['’]?\s*s|womens|kid['’]?\s*s|kids)\s+/i, '').trim();
  return stripped || rawTitle || 'General Item';
}

function getPublicDepartment(item) {
  if (item && item.department && item.department.trim()) {
    const cleaned = item.department.trim();
    if (/^(men['’]?\s*s|mens|men)$/i.test(cleaned)) return 'MEN’S';
    if (/^(ladies|lady|women['’]?\s*s|womens|women)$/i.test(cleaned)) return 'LADIES';
    if (/^(kid['’]?\s*s|kids|kid|children)$/i.test(cleaned)) return 'KID’S';
  }
  const combined = `${item.department || ''} ${item.title || ''} ${item.category || ''}`;
  if (/\b(kid['’\s]?s?|child(ren)?|baby|infant|toddler|junior)\b/i.test(combined)) return 'KID’S';
  if (/\b(lad(y|ies)|wom[ae]n['’\s]?s?|female|girl['’\s]?s?)\b/i.test(combined)) return 'LADIES';
  if (/\b(m[ae]n['’\s]?s?|male|boy['’\s]?s?|gents?)\b/i.test(combined)) return 'MEN’S';
  return '';
}

function getPublicNormalizedCategory(item) {
  const raw = (item && item.category ? item.category : '').trim();
  const lower = raw.toLowerCase().replace(/[’'`]/g, "'");
  if (lower === 'knit' || lower === 'knitwear') return 'KNIT';
  if (lower === 'woven') return 'WOVEN';
  if (lower === 'sweater' || lower === 'sweaters') return 'SWEATER';

  // Legacy items whose category was stored as MEN'S/LADIES/KID'S: infer garment category
  const isLegacyDept =
    lower === "men's" || lower === 'mens' || lower === 'men' ||
    lower === 'ladies' || lower === 'lady' ||
    lower === "kid's" || lower === 'kids' || lower === 'kid';
  if (isLegacyDept || !raw) {
    const text = `${item.itemName || ''} ${item.title || ''} ${item.description || ''}`;
    if (/\b(sweater|cardigan|pullover|merino|wool|12gg|7gg|5gg|jacquard)\b/i.test(text)) return 'SWEATER';
    if (/\b(woven|denim|twill|poplin|linen|oxford|chino|overcoat)\b/i.test(text)) return 'WOVEN';
    return 'KNIT';
  }
  return raw.toUpperCase();
}

let allPortfolioItemsCache = [];
let activePortfolioCatFilter = 'ALL';
let activePortfolioCatIdx = 0;
let activePortfolioItemKeyFilter = 'ALL';
let portfolioAutoScrollRaf = null;
let portfolioScrollPaused = false;

function stopPortfolioAutoScroll() {
  if (portfolioAutoScrollRaf) {
    cancelAnimationFrame(portfolioAutoScrollRaf);
    portfolioAutoScrollRaf = null;
  }
}

function getPortfolioItemsForCategory() {
  if (activePortfolioCatIdx === 0 || activePortfolioCatFilter === 'ALL') {
    return [...allPortfolioItemsCache];
  }
  const target = activePortfolioCatFilter.toLowerCase();
  return allPortfolioItemsCache.filter(item => {
    const rawCat = (item.category || '').trim().toLowerCase();
    const normCat = getPublicNormalizedCategory(item).toLowerCase();
    return rawCat === target || normCat === target;
  });
}

// Portfolio Grid Renderer (Full uncropped pictures, grouped by Item Name, auto-scrolling horizontally)
function renderPortfolioGrid(items) {
  allPortfolioItemsCache = Array.isArray(items) ? items : [];
  activePortfolioCatFilter = 'ALL';
  activePortfolioCatIdx = 0;
  activePortfolioItemKeyFilter = 'ALL';
  renderPortfolioCarouselView();
}

function renderPortfolioCarouselView() {
  const grid = document.getElementById('portfolio-grid');
  if (!grid) return;

  stopPortfolioAutoScroll();
  grid.innerHTML = '';

  const catFiltered = getPortfolioItemsForCategory();
  if (catFiltered.length === 0) {
    grid.innerHTML = `<div class="portfolio-empty-state">No products available in this category yet.</div>`;
    return;
  }

  // Group items by normalized Item Name so all T-Shirts stay together, Track Pants together, etc.
  const groupMap = new Map();
  catFiltered.forEach(item => {
    const itemName = getPublicItemName(item);
    const key = normalizePublicItemKey(itemName) || 'general item';
    if (!groupMap.has(key)) {
      groupMap.set(key, { key, label: itemName.toUpperCase(), items: [] });
    }
    groupMap.get(key).items.push(item);
  });

  const sortedGroups = Array.from(groupMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label)
  );

  // Reset item filter if the previously chosen group is no longer in this category
  if (activePortfolioItemKeyFilter !== 'ALL' && !groupMap.has(activePortfolioItemKeyFilter)) {
    activePortfolioItemKeyFilter = 'ALL';
  }

  // Build ordered list of visible items (grouped cleanly by Item Name)
  const orderedItems = [];
  sortedGroups.forEach(group => {
    if (activePortfolioItemKeyFilter === 'ALL' || activePortfolioItemKeyFilter === group.key) {
      group.items.forEach(it => orderedItems.push(it));
    }
  });

  // Main full-width showcase container
  const showcase = document.createElement('div');
  showcase.className = 'portfolio-showcase-container';

  // 1. Item Name Group Filter Bar (allows viewing ALL scrolling together or focusing one Item Name group)
  const pillsBar = document.createElement('div');
  pillsBar.className = 'portfolio-item-pills';

  const allPill = document.createElement('button');
  allPill.type = 'button';
  allPill.className = `portfolio-item-pill ${activePortfolioItemKeyFilter === 'ALL' ? 'active' : ''}`;
  allPill.innerHTML = `ALL ITEMS <span class="pill-count">${catFiltered.length}</span>`;
  allPill.addEventListener('click', () => {
    activePortfolioItemKeyFilter = 'ALL';
    renderPortfolioCarouselView();
  });
  pillsBar.appendChild(allPill);

  sortedGroups.forEach(group => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `portfolio-item-pill ${activePortfolioItemKeyFilter === group.key ? 'active' : ''}`;
    pill.innerHTML = `${escapeHTML(group.label)} <span class="pill-count">${group.items.length}</span>`;
    pill.addEventListener('click', () => {
      activePortfolioItemKeyFilter = group.key;
      renderPortfolioCarouselView();
    });
    pillsBar.appendChild(pill);
  });

  showcase.appendChild(pillsBar);

  // 2. Horizontal Scrolling Product Carousel
  const carouselShell = document.createElement('div');
  carouselShell.className = 'portfolio-carousel-shell';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'portfolio-carousel-nav portfolio-carousel-prev';
  prevBtn.setAttribute('aria-label', 'Scroll products left');
  prevBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>`;

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'portfolio-carousel-nav portfolio-carousel-next';
  nextBtn.setAttribute('aria-label', 'Scroll products right');
  nextBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

  const viewport = document.createElement('div');
  viewport.className = 'portfolio-carousel-viewport';

  const track = document.createElement('div');
  track.className = 'portfolio-carousel-track';

  const buildCard = (item) => {
    const card = document.createElement('div');
    card.className = 'portfolio-item portfolio-slide-card';
    card.setAttribute('data-category', getPublicNormalizedCategory(item));
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    const displayTitle = getPublicItemName(item).toUpperCase();
    const normCat = getPublicNormalizedCategory(item);
    const dept = getPublicDepartment(item);
    const metaBadge = dept ? `${normCat} • ${dept}` : normCat;
    card.setAttribute('aria-label', `View details for ${displayTitle}`);

    let imgSrc = item.image || '';
    if (imgSrc.startsWith('/uploads/') && !imgSrc.includes('.')) {
      imgSrc = 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&q=80&w=600';
    }

    card.innerHTML = `
      <div class="portfolio-slide-img-stage">
        <img src="${sanitizeURL(imgSrc)}" alt="${escapeHTML(displayTitle)}" loading="eager" decoding="async" onerror="this.src='https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&q=80&w=600'">
      </div>
      <div class="portfolio-slide-caption">
        <span class="portfolio-cat">${escapeHTML(metaBadge)}</span>
        <h4 class="portfolio-title-text">${escapeHTML(displayTitle)}</h4>
        <p class="portfolio-desc">${escapeHTML(item.description || '')}</p>
      </div>
    `;

    card.addEventListener('click', () => {
      openPortfolioLightbox(item, imgSrc);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPortfolioLightbox(item, imgSrc);
      }
    });
    return card;
  };

  // Duplicate cards once when 2+ items exist to enable seamless continuous scrolling
  const shouldLoop = orderedItems.length >= 2;
  orderedItems.forEach(item => track.appendChild(buildCard(item)));
  if (shouldLoop) {
    orderedItems.forEach(item => {
      const cloneCard = buildCard(item);
      cloneCard.setAttribute('aria-hidden', 'true');
      track.appendChild(cloneCard);
    });
  }

  viewport.appendChild(track);
  carouselShell.appendChild(prevBtn);
  carouselShell.appendChild(viewport);
  carouselShell.appendChild(nextBtn);
  showcase.appendChild(carouselShell);
  grid.appendChild(showcase);

  // Manual arrow controls
  const scrollStep = 330;
  prevBtn.addEventListener('click', () => {
    const half = shouldLoop ? track.scrollWidth / 2 : 0;
    if (shouldLoop && viewport.scrollLeft <= 10 && half > 0) {
      viewport.scrollLeft = half;
    }
    viewport.scrollBy({ left: -scrollStep, behavior: 'smooth' });
  });

  nextBtn.addEventListener('click', () => {
    viewport.scrollBy({ left: scrollStep, behavior: 'smooth' });
  });

  // Pause auto-scroll on hover / touch / focus
  portfolioScrollPaused = false;
  const pauseScroll = () => { portfolioScrollPaused = true; };
  const resumeScroll = () => { portfolioScrollPaused = false; };

  carouselShell.addEventListener('mouseenter', pauseScroll);
  carouselShell.addEventListener('mouseleave', resumeScroll);
  carouselShell.addEventListener('touchstart', pauseScroll, { passive: true });
  carouselShell.addEventListener('touchend', () => {
    setTimeout(resumeScroll, 2000);
  }, { passive: true });
  carouselShell.addEventListener('focusin', pauseScroll);
  carouselShell.addEventListener('focusout', resumeScroll);

  // Smooth continuous auto-scroll loop
  if (shouldLoop) {
    let exactPos = 0;
    const speedPxPerFrame = 0.85;

    const tick = () => {
      if (!document.body.contains(viewport)) {
        stopPortfolioAutoScroll();
        return;
      }
      if (!portfolioScrollPaused && viewport.scrollWidth > viewport.clientWidth) {
        if (Math.abs(viewport.scrollLeft - exactPos) > 2) {
          exactPos = viewport.scrollLeft;
        }
        exactPos += speedPxPerFrame;
        const halfWidth = track.scrollWidth / 2;
        if (halfWidth > 0 && exactPos >= halfWidth) {
          exactPos -= halfWidth;
        }
        viewport.scrollLeft = exactPos;
      } else {
        exactPos = viewport.scrollLeft;
      }
      portfolioAutoScrollRaf = requestAnimationFrame(tick);
    };
    portfolioAutoScrollRaf = requestAnimationFrame(tick);
  }
}

// Portfolio Lightbox Modal Logic
function openPortfolioLightbox(item, imgSrc) {
  const modal = document.getElementById('portfolio-lightbox');
  const imgEl = document.getElementById('lightbox-img');
  const catEl = document.getElementById('lightbox-cat');
  const titleEl = document.getElementById('lightbox-title');
  const descEl = document.getElementById('lightbox-desc');
  const inquireBtn = document.getElementById('lightbox-inquire-btn');
  
  if (!modal || !item) return;

  const displayTitle = getPublicItemName(item).toUpperCase();
  const normCat = getPublicNormalizedCategory(item);
  const dept = getPublicDepartment(item);
  const metaBadge = dept ? `${normCat} • ${dept}` : normCat;

  if (imgEl) {
    imgEl.src = sanitizeURL(imgSrc);
    imgEl.alt = displayTitle || 'Product Preview';
  }
  if (catEl) catEl.innerText = metaBadge;
  if (titleEl) titleEl.innerText = displayTitle;
  if (descEl) descEl.innerText = item.description || '';

  if (inquireBtn) {
    inquireBtn.onclick = () => {
      closePortfolioLightbox();
      const contactSection = document.getElementById('contact');
      if (contactSection) {
        contactSection.scrollIntoView({ behavior: 'smooth' });
      }
      const subjectInput = document.getElementById('form-subject');
      if (subjectInput) {
        subjectInput.value = `Inquiry: ${displayTitle} (${metaBadge})`;
      }
      const messageInput = document.getElementById('form-message');
      if (messageInput) {
        setTimeout(() => messageInput.focus(), 600);
      }
    };
  }

  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closePortfolioLightbox() {
  const modal = document.getElementById('portfolio-lightbox');
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function setupPortfolioLightbox() {
  const modal = document.getElementById('portfolio-lightbox');
  const backdrop = document.getElementById('lightbox-backdrop');
  const closeBtn = document.getElementById('lightbox-close');

  if (backdrop) backdrop.addEventListener('click', closePortfolioLightbox);
  if (closeBtn) closeBtn.addEventListener('click', closePortfolioLightbox);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && modal.classList.contains('active')) {
      closePortfolioLightbox();
    }
  });
}

// Real-time category filter (updates grouped scrolling showcase)
function filterPortfolio(category, idx) {
  activePortfolioCatFilter = idx === 0 ? 'ALL' : (category || 'ALL').trim();
  activePortfolioCatIdx = idx;
  activePortfolioItemKeyFilter = 'ALL';
  renderPortfolioCarouselView();
}

// Scroll Trigger Animation Engine
function setupScrollReveal() {
  const revealElements = document.querySelectorAll('.scroll-reveal');
  const observerOptions = {
    root: null,
    threshold: 0.12,
    rootMargin: '0px'
  };

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        // Unobserve to keep static reveal
        obs.unobserve(entry.target);
      }
    });
  }, observerOptions);

  revealElements.forEach(el => observer.observe(el));
}

// Active dynamic canvas for tech theme
function handleCanvasBackground(themeName) {
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return;

  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }

  if (themeName !== 'tech') {
    canvas.style.display = 'none';
    return;
  }

  canvas.style.display = 'block';
  const ctx = canvas.getContext('2d');

  let width = canvas.width = canvas.offsetWidth;
  let height = canvas.height = canvas.offsetHeight;

  // Mouse tracking variables
  const mouse = {
    x: null,
    y: null,
    radius: 150
  };

  const heroElement = document.getElementById('hero');
  const handleMouseMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  };

  const handleMouseLeave = () => {
    mouse.x = null;
    mouse.y = null;
  };

  if (heroElement) {
    heroElement.addEventListener('mousemove', handleMouseMove);
    heroElement.addEventListener('mouseleave', handleMouseLeave);
  }

  window.addEventListener('resize', () => {
    if (activeTheme === 'tech') {
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    }
  });

  // Particle models
  const particles = [];
  const particleCount = 60;
  
  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      r: Math.random() * 2.5 + 1
    });
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(0, 242, 254, 0.5)';
    ctx.strokeStyle = 'rgba(0, 242, 254, 0.08)';
    
    // Update and draw particles
    particles.forEach(p => {
      // Gentle push away from mouse
      if (mouse.x !== null && mouse.y !== null) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.hypot(dx, dy);
        if (dist < mouse.radius) {
          const force = (mouse.radius - dist) / mouse.radius;
          const angle = Math.atan2(dy, dx);
          p.x += Math.cos(angle) * force * 2.5;
          p.y += Math.sin(angle) * force * 2.5;
        }
      }

      p.x += p.vx;
      p.y += p.vy;

      // Wrap around bounds properly
      if (p.x < 0) { p.x = 0; p.vx *= -1; }
      if (p.x > width) { p.x = width; p.vx *= -1; }
      if (p.y < 0) { p.y = 0; p.vy *= -1; }
      if (p.y > height) { p.y = height; p.vy *= -1; }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw connecting lines between particles
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(0, 242, 254, 0.08)';
    for (let i = 0; i < particleCount; i++) {
      for (let j = i + 1; j < particleCount; j++) {
        const dist = Math.hypot(particles[i].x - particles[j].x, particles[i].y - particles[j].y);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.stroke();
        }
      }
    }

    // Draw connecting lines to mouse position
    if (mouse.x !== null && mouse.y !== null) {
      particles.forEach(p => {
        const dist = Math.hypot(p.x - mouse.x, p.y - mouse.y);
        if (dist < mouse.radius) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(0, 242, 254, ${0.45 * (1 - dist / mouse.radius)})`;
          ctx.lineWidth = 1;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      });
    }

    animationFrameId = requestAnimationFrame(draw);
  }

  draw();
}

// Dynamic toast message helper
function showToast(message, isError = false) {
  const toast = document.getElementById('toast-message');
  toast.innerText = message;
  toast.className = 'toast-msg';
  if (isError) {
    toast.classList.add('error');
  }
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

function startHeroSlideshow() {
  if (heroSlideshowInterval) {
    clearInterval(heroSlideshowInterval);
  }
  
  let currentSlideIdx = 0;
  heroSlideshowInterval = setInterval(() => {
    const slides = document.querySelectorAll('.hero-slide');
    if (slides.length <= 1) {
      clearInterval(heroSlideshowInterval);
      return;
    }
    
    slides[currentSlideIdx].classList.remove('active');
    currentSlideIdx = (currentSlideIdx + 1) % slides.length;
    slides[currentSlideIdx].classList.add('active');
  }, 5000);
}

function applyPageLayout() {
  if (!cmsData || !cmsData.layout) return;

  const layout = cmsData.layout;
  
  // 1. Reorder sections inside <main>
  if (layout.sectionsOrder && Array.isArray(layout.sectionsOrder)) {
    const main = document.querySelector('main');
    if (main) {
      layout.sectionsOrder.forEach(sectionId => {
        const section = document.getElementById(sectionId);
        if (section) {
          main.appendChild(section);
        }
      });
    }
  }

  // 2. Apply custom top/bottom padding
  if (layout.sectionsPadding) {
    Object.keys(layout.sectionsPadding).forEach(sectionId => {
      const section = document.getElementById(sectionId);
      if (section) {
        const padding = layout.sectionsPadding[sectionId];
        const topVal = padding.top !== undefined ? padding.top : '6';
        const bottomVal = padding.bottom !== undefined ? padding.bottom : '6';
        
        section.style.paddingTop = `${topVal}rem`;
        section.style.paddingBottom = `${bottomVal}rem`;
      }
    });
  }
}

// Translation helper for Bengali digits
const BENGALI_DIGITS_MAP = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBengaliDigits(numStr) {
  return numStr.toString().replace(/[0-9]/g, w => BENGALI_DIGITS_MAP[parseInt(w, 10)]);
}

// Animate stats counters count-up effect
function animateCounters() {
  const counters = document.querySelectorAll('.stat-value');
  
  counters.forEach(counter => {
    const targetText = counter.getAttribute('data-target');
    if (!targetText) return;
    
    // Check if target contains Bengali digits
    const isBengali = /[০-৯]/.test(targetText);
    
    // Match digits matching the pattern
    const digitRegex = isBengali ? /[০-৯]+/g : /[0-9]+/g;
    const digitsMatch = targetText.match(digitRegex);
    if (!digitsMatch) {
      counter.innerText = targetText; // Fallback directly if no numbers found
      return;
    }
    
    const rawDigits = digitsMatch[0];
    
    // Parse digits to calculate target integer
    let englishDigits = rawDigits;
    if (isBengali) {
      const bnMap = {'০':0,'১':1,'২':2,'৩':3,'৪':4,'৫':5,'৬':6,'৭':7,'৮':8,'৯':9};
      englishDigits = rawDigits.split('').map(char => bnMap[char]).join('');
    }
    
    const targetValue = parseInt(englishDigits, 10);
    if (isNaN(targetValue)) {
      counter.innerText = targetText;
      return;
    }
    
    const suffix = targetText.replace(digitRegex, '');
    
    const duration = 1500; // Animation duration in ms
    const startTime = performance.now();
    
    function updateCounter(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Quadratic out easing
      const easeProgress = progress * (2 - progress);
      const currentValue = Math.floor(easeProgress * targetValue);
      
      let displayValue = currentValue.toString();
      if (isBengali) {
        displayValue = toBengaliDigits(displayValue);
      }
      
      counter.innerText = displayValue + suffix;
      
      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        counter.innerText = targetText; // Enforce exact target final value
      }
    }
    
    requestAnimationFrame(updateCounter);
  });
}

// Intersection observer to trigger counters animation on scroll
function setupStatsObserver() {
  const statsGrid = document.getElementById('stats-container');
  if (!statsGrid) return;
  
  const observerOptions = {
    root: null,
    threshold: 0.15
  };
  
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounters();
        obs.unobserve(entry.target);
      }
    });
  }, observerOptions);
  
  observer.observe(statsGrid);
}

// Dynamically set the browser tab favicon
function applyFavicon() {
  const existingFavicons = document.querySelectorAll("link[rel~='icon']");
  existingFavicons.forEach(el => el.parentNode.removeChild(el));

  const faviconLink = document.createElement('link');
  faviconLink.rel = 'icon';
  faviconLink.type = 'image/png';
  faviconLink.href = '/images/favicon.png?v=20261207d';
  document.head.appendChild(faviconLink);
}
