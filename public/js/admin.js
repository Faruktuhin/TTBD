let cmsData = null;
let submissionsData = [];
let activeTheme = 'corporate';
let editingLang = 'en';
let trafficChart = null;
let categoriesChart = null;
let heroBackgroundImages = [];
let isDirty = false;

// Alert before unload if there are unsaved changes
window.addEventListener('beforeunload', (e) => {
  if (isDirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Secure fetch wrapper that includes Bearer token and handles auth errors
async function secureFetch(url, options = {}) {
  const token = localStorage.getItem('togatex_admin_token');
  if (!options.headers) {
    options.headers = {};
  }
  if (token) {
    options.headers['Authorization'] = `Bearer ${token}`;
  }
  
  const response = await fetch(url, options);
  if (response.status === 401) {
    localStorage.removeItem('togatex_admin_token');
    document.getElementById('admin-login-overlay').style.display = 'flex';
    document.getElementById('admin-main-layout').style.display = 'none';
    const errorMsg = document.getElementById('login-error-msg');
    if (errorMsg) {
      errorMsg.style.display = 'block';
      errorMsg.innerText = 'Your session has expired. Please log in again.';
    }
    throw new Error('Session expired');
  }
  return response;
}

document.addEventListener('DOMContentLoaded', async () => {
  // Load logo configurations publicly before session check
  try {
    const res = await fetch('/api/content');
    if (res.ok) {
      cmsData = await res.json();
      renderAdminLogos();
    }
  } catch (err) {
    console.error('Failed to load logo configs on start:', err);
  }
  checkSession();
  setupLoginHandler();
});

// Auth Session Check
function checkSession() {
  const token = localStorage.getItem('togatex_admin_token');
  if (token) {
    document.getElementById('admin-login-overlay').style.display = 'none';
    document.getElementById('admin-main-layout').style.display = 'flex';
    bootstrapDashboard();
  } else {
    document.getElementById('admin-login-overlay').style.display = 'flex';
    document.getElementById('admin-main-layout').style.display = 'none';
  }
}

// Perform authenticate request
function setupLoginHandler() {
  const loginForm = document.getElementById('admin-login-form');
  const errorMsg = document.getElementById('login-error-msg');
  
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      
      const data = await response.json();
      if (response.ok && data.success) {
        localStorage.setItem('togatex_admin_token', data.token);
        errorMsg.style.display = 'none';
        checkSession();
      } else {
        throw new Error(data.error || data.message || 'Invalid credentials');
      }
    } catch (err) {
      errorMsg.style.display = 'block';
      errorMsg.innerText = err.message;
    }
  });

  // Logout handler
  document.getElementById('btn-admin-logout').addEventListener('click', () => {
    isDirty = false;
    localStorage.removeItem('togatex_admin_token');
    checkSession();
  });
}

// Bootstrap dashboard panels and data
async function bootstrapDashboard() {
  try {
    // 1. Fetch CMS content
    const contentRes = await secureFetch('/api/content');
    if (!contentRes.ok) throw new Error('Could not fetch CMS configuration');
    cmsData = await contentRes.json();
    
    // Set active theme globally
    activeTheme = cmsData.activeTheme || 'corporate';
    populateEditingLangDropdown();

    // Render admin logo dynamically
    renderAdminLogos();

    // 2. Fetch submissions
    await fetchSubmissions();

    // 3. Setup tabs switching
    setupTabs();

    // 4. Load Visual Form Data
    populateThemeTab();
    populateHeroAboutTab();
    populateServicesTab();
    populatePortfolioTab();
    populateContactTab();
    populateSEOTab();
    populateNavbarTab();
    populateLayoutTab();
    populateBuyersTab();
    populateAccountTab();

    // 5. Draw Charts
    await loadDashboardAnalytics();

    // 6. Setup general click handlers
    document.getElementById('btn-save-all-cms').addEventListener('click', saveAllCMSChanges);
    document.getElementById('btn-add-buyer').onclick = () => openBuyerModal();

    // Setup logo type change listener
    const logoTypeSelect = document.getElementById('logo-type');
    if (logoTypeSelect && !logoTypeSelect.dataset.listenerAttached) {
      logoTypeSelect.addEventListener('change', (e) => {
        toggleLogoInputs(e.target.value);
      });
      logoTypeSelect.dataset.listenerAttached = 'true';
    }

    // 7. Setup file uploaders
    setupUploadZone('hero-bg-dropzone', 'hero-bg-file', 'hero-bg-src', 'hero-bg-preview-wrap', 'hero-bg-preview-img', 'hero-bg-preview-url');
    setupUploadZone('about-img-dropzone', 'about-img-file', null, 'about-img-preview-wrap', 'about-img-preview-img', 'about-img-preview-url');
    setupUploadZone('portfolio-upload-dropzone', 'portfolio-modal-file', 'portfolio-modal-url', 'portfolio-modal-preview-wrap', 'portfolio-modal-preview-img', 'portfolio-modal-preview-url');
    setupUploadZone('team-upload-dropzone', 'team-modal-file', 'team-modal-img', 'team-modal-preview-wrap', 'team-modal-preview-img', 'team-modal-preview-url');
    setupUploadZone('logo-img-dropzone', 'logo-img-file', 'logo-image-url', 'logo-img-preview-wrap', 'logo-img-preview-img', 'logo-img-preview-url');
    setupUploadZone('buyer-upload-dropzone', 'buyer-modal-file', 'buyer-modal-url', 'buyer-modal-preview-wrap', 'buyer-modal-preview-img', 'buyer-modal-preview-url');

    // Register manual URL preview listeners
    setupPreviewUpdateListener('portfolio-modal-url', 'portfolio-modal-preview-wrap', 'portfolio-modal-preview-img', 'portfolio-modal-preview-url');
    setupPreviewUpdateListener('team-modal-img', 'team-modal-preview-wrap', 'team-modal-preview-img', 'team-modal-preview-url');
    setupPreviewUpdateListener('logo-image-url', 'logo-img-preview-wrap', 'logo-img-preview-img', 'logo-img-preview-url');
    setupPreviewUpdateListener('buyer-modal-url', 'buyer-modal-preview-wrap', 'buyer-modal-preview-img', 'buyer-modal-preview-url');

    // 8. Register change trackers
    setupChangeTrackers();
  } catch (err) {
    console.error('Bootstrap error:', err);
    showToast('Failed to bootstrap admin control panels.', true);
  }
}

// Tab navigation routing
function setupTabs() {
  const menuItems = document.querySelectorAll('.admin-menu-list li');
  const panels = document.querySelectorAll('.admin-panel');
  const titleHeader = document.getElementById('admin-current-view-title');

  menuItems.forEach(item => {
    item.addEventListener('click', () => {
      const tabId = item.getAttribute('data-tab');
      
      menuItems.forEach(m => m.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));
      
      item.classList.add('active');
      document.getElementById(`panel-${tabId}`).classList.add('active');
      titleHeader.innerText = item.querySelector('button').innerText.trim();

      if (tabId === 'dashboard') {
        loadDashboardAnalytics();
      }
    });
  });
}

// Save Full Configuration back to server database

// Dynamically populate the editing language dropdown
function populateEditingLangDropdown() {
  const select = document.getElementById('admin-editing-lang');
  if (!select) return;
  select.innerHTML = '';
  
  const activeLangs = cmsData.languages;
  const isEditingLangActive = activeLangs.some(l => l.code === editingLang);
  if (!isEditingLangActive && activeLangs.length > 0) {
    editingLang = activeLangs[0].code;
  }
  
  activeLangs.forEach(l => {
    const opt = document.createElement('option');
    opt.value = l.code;
    opt.innerText = l.name;
    opt.style.backgroundColor = '#1E293B';
    opt.style.color = '#FFFFFF';
    if (l.code === editingLang) opt.selected = true;
    select.appendChild(opt);
  });
  
  if (!select.dataset.listenerAttached) {
    select.addEventListener('change', (e) => {
      const newLang = e.target.value;
      if (newLang === editingLang) return;
      
      saveFormToMemory(editingLang);
      editingLang = newLang;
      
      populateHeroAboutTab();
      populateServicesTab();
      populatePortfolioTab();
      populateContactTab();
      populateNavbarTab();
      populateBuyersTab();
      populateSEOTab();
      
      showToast(`Switched editing workspace to: ${cmsData.languages.find(l => l.code === editingLang).name}`);
    });
    select.dataset.listenerAttached = 'true';
  }
}

// Save inputs of the currently edited language block
function saveFormToMemory(lang) {
  if (!cmsData || !cmsData.content || !cmsData.content[lang]) return;
  const langBlock = cmsData.content[lang];

  // Hero Section
  langBlock.hero.headline = document.getElementById('hero-edit-headline').value;
  langBlock.hero.subtext = document.getElementById('hero-edit-subtext').value;
  langBlock.hero.ctaText = document.getElementById('hero-edit-cta-text').value;
  langBlock.hero.ctaLink = document.getElementById('hero-edit-cta-link').value;
  langBlock.hero.titleFontSize = document.getElementById('hero-title-size').value;
  langBlock.hero.subtextFontSize = document.getElementById('hero-subtext-size').value;
  langBlock.hero.backgroundType = document.getElementById('hero-bg-type').value;
  langBlock.hero.backgroundImages = heroBackgroundImages;
  langBlock.hero.backgroundSrc = heroBackgroundImages[0] || '';

  // About Section
  langBlock.aboutSection.title = document.getElementById('about-edit-title').value;
  langBlock.aboutSection.subtitle = document.getElementById('about-edit-subtitle').value;
  langBlock.aboutSection.storyTitle = document.getElementById('about-edit-story-title').value;
  langBlock.aboutSection.storyContent = document.getElementById('about-edit-story-content').value;
  
  const previewAboutImg = document.getElementById('about-img-preview-url').innerText;
  if (previewAboutImg) {
    langBlock.aboutSection.aboutImage = previewAboutImg;
  }

  // Contact Info
  langBlock.contactSection.phoneDetail = document.getElementById('contact-edit-phone').value;
  langBlock.contactSection.emailDetail = document.getElementById('contact-edit-email').value;
  langBlock.contactSection.addressDetail = document.getElementById('contact-edit-address').value;

  // Navigation & Logo
  langBlock.header.logoType = document.getElementById('logo-type').value;
  langBlock.header.logoText = document.getElementById('logo-text-input').value;
  langBlock.header.logoImg = document.getElementById('logo-image-url').value;
  langBlock.header.logoHeight = document.getElementById('logo-height-input').value || '45';

  langBlock.header.navHome = document.getElementById('nav-home-text').value;
  langBlock.header.navHomeLink = document.getElementById('nav-home-link').value;
  langBlock.header.navServices = document.getElementById('nav-services-text').value;
  langBlock.header.navServicesLink = document.getElementById('nav-services-link').value;
  langBlock.header.navAbout = document.getElementById('nav-about-text').value;
  langBlock.header.navAboutLink = document.getElementById('nav-about-link').value;
  langBlock.header.navPortfolio = document.getElementById('nav-portfolio-text').value;
  langBlock.header.navPortfolioLink = document.getElementById('nav-portfolio-link').value;
  langBlock.header.navContact = document.getElementById('nav-contact-text').value;
  langBlock.header.navContactLink = document.getElementById('nav-contact-link').value;
  langBlock.header.navAdmin = document.getElementById('nav-admin-text').value;

  // Portfolio Categories
  const portfolioCatsInput = document.getElementById('portfolio-categories-input');
  if (portfolioCatsInput) {
    const parsedCats = portfolioCatsInput.value
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);
    if (parsedCats.length > 0) {
      langBlock.portfolioCategories = parsedCats;
    }
  }

  // Buyers Section
  if (!langBlock.buyersSection) langBlock.buyersSection = {};
  langBlock.buyersSection.title = document.getElementById('buyers-section-title-input').value;
  langBlock.buyersSection.subtitle = document.getElementById('buyers-section-subtitle-input').value;
}

// Replicate language-independent fields to all language blocks
function synchronizeLanguageIndependentFields(cmsData, sourceLang) {
  const source = cmsData.content[sourceLang];
  if (!source) return;

  Object.keys(cmsData.content).forEach(lang => {
    if (lang === sourceLang) return;
    const target = cmsData.content[lang];
    if (!target) return;

    // 1. Navbar logo and settings
    if (source.header && target.header) {
      target.header.logoType = source.header.logoType;
      target.header.logoImg = source.header.logoImg;
      target.header.logoHeight = source.header.logoHeight;
      target.header.logoText = source.header.logoText;
      target.header.navHomeLink = source.header.navHomeLink;
      target.header.navServicesLink = source.header.navServicesLink;
      target.header.navAboutLink = source.header.navAboutLink;
      target.header.navPortfolioLink = source.header.navPortfolioLink;
      target.header.navContactLink = source.header.navContactLink;
    }

    // 2. Hero backgrounds and sizes
    if (source.hero && target.hero) {
      target.hero.backgroundType = source.hero.backgroundType;
      target.hero.backgroundSrc = source.hero.backgroundSrc;
      target.hero.backgroundImages = source.hero.backgroundImages || [];
      target.hero.backgroundOverlay = source.hero.backgroundOverlay;
      target.hero.titleFontSize = source.hero.titleFontSize;
      target.hero.subtextFontSize = source.hero.subtextFontSize;
      target.hero.ctaLink = source.hero.ctaLink;
    }

    // 3. About image
    if (source.aboutSection && target.aboutSection) {
      target.aboutSection.aboutImage = source.aboutSection.aboutImage;
    }

    // 4. Services list alignment
    if (source.services && target.services) {
      const newTargetServices = [];
      source.services.forEach(srcS => {
        const tgtS = target.services.find(s => s.id === srcS.id) || {};
        newTargetServices.push({
          id: srcS.id,
          title: tgtS.title || srcS.title,
          description: tgtS.description || srcS.description,
          icon: srcS.icon
        });
      });
      target.services = newTargetServices;
    }

    // 5. Stats list alignment
    if (source.stats && target.stats) {
      const newTargetStats = [];
      source.stats.forEach(srcStat => {
        const tgtStat = target.stats.find(s => s.id === srcStat.id) || {};
        newTargetStats.push({
          id: srcStat.id,
          value: srcStat.value,
          label: tgtStat.label || srcStat.label
        });
      });
      target.stats = newTargetStats;
    }

    // 6. Team list alignment
    if (source.team && target.team) {
      const newTargetTeam = [];
      source.team.forEach(srcT => {
        const tgtT = target.team.find(t => t.id === srcT.id) || {};
        newTargetTeam.push({
          id: srcT.id,
          name: tgtT.name || srcT.name,
          role: tgtT.role || srcT.role,
          image: srcT.image,
          linkedin: srcT.linkedin,
          email: srcT.email
        });
      });
      target.team = newTargetTeam;
    }

    // 7. Portfolio list & categories alignment
    if (source.portfolioCategories && Array.isArray(source.portfolioCategories)) {
      target.portfolioCategories = [...source.portfolioCategories];
    }
    if (source.portfolio && target.portfolio) {
      const newTargetPortfolio = [];
      source.portfolio.forEach(srcP => {
        const tgtP = target.portfolio.find(p => p.id === srcP.id) || {};
        newTargetPortfolio.push({
          id: srcP.id,
          title: srcP.itemName || srcP.title || tgtP.title,
          itemName: srcP.itemName || tgtP.itemName || srcP.title,
          department: srcP.department || tgtP.department || '',
          category: srcP.category,
          description: tgtP.description || srcP.description,
          image: srcP.image,
          link: srcP.link
        });
      });
      target.portfolio = newTargetPortfolio;
    }

    // 8. Buyers list alignment
    if (source.buyers && target.buyers) {
      const newTargetBuyers = [];
      source.buyers.forEach(srcB => {
        const tgtB = target.buyers.find(b => b.id === srcB.id) || {};
        newTargetBuyers.push({
          id: srcB.id,
          name: tgtB.name || srcB.name,
          image: srcB.image
        });
      });
      target.buyers = newTargetBuyers;
    }

    // 9. Contact details alignment
    if (source.contactSection && target.contactSection) {
      target.contactSection.phoneDetail = source.contactSection.phoneDetail;
      target.contactSection.emailDetail = source.contactSection.emailDetail;
    }
  });
}

async function saveAllCMSChanges() {
  try {
    // Collect settings from Theme tab
    const activeThemeCard = document.querySelector('.theme-card-option.selected');
    if (activeThemeCard) {
      cmsData.activeTheme = activeThemeCard.getAttribute('data-theme');
    }
    cmsData.interactivity.scrollAnimations = document.getElementById('theme-scroll-anim').value === 'true';
    cmsData.interactivity.parallaxEnabled = document.getElementById('theme-parallax').value === 'true';

    // Collect custom values for selected theme
    if (currentCustomizingTheme && cmsData.themeSettings[currentCustomizingTheme]) {
      const settings = cmsData.themeSettings[currentCustomizingTheme];
      settings.colors.primary = document.getElementById('theme-color-primary').value;
      settings.colors.secondary = document.getElementById('theme-color-secondary').value;
      settings.colors.accent = document.getElementById('theme-color-accent').value;
      settings.colors.text = document.getElementById('theme-color-text').value;
      settings.colors.background = document.getElementById('theme-color-bg').value;
      settings.colors.cardBg = document.getElementById('theme-color-cardbg').value;
      settings.colors.border = document.getElementById('theme-color-border').value;
      
      settings.typography.headingFont = document.getElementById('theme-font-heading').value;
      settings.typography.bodyFont = document.getElementById('theme-font-body').value;
      
      settings.ui.borderRadius = document.getElementById('theme-border-radius').value;
      settings.ui.borderWeight = document.getElementById('theme-border-weight').value;
    }

    // Save inputs of the currently edited language block
    saveFormToMemory(editingLang);

    // Sync logo, images, layout structure, etc. across all languages
    synchronizeLanguageIndependentFields(cmsData, editingLang);

    // Collect settings from Layout & Spacing
    const layoutItems = document.querySelectorAll('.layout-section-item');
    const sectionsOrder = [];
    const sectionsPadding = {};
    
    layoutItems.forEach(item => {
      const sectionId = item.getAttribute('data-section-id');
      sectionsOrder.push(sectionId);
      
      const topVal = item.querySelector('.top-padding-slider').value;
      const bottomVal = item.querySelector('.bottom-padding-slider').value;
      
      sectionsPadding[sectionId] = {
        top: topVal,
        bottom: bottomVal
      };
    });
    
    cmsData.layout = {
      sectionsOrder: sectionsOrder,
      sectionsPadding: sectionsPadding
    };

    // Collect SEO details
    cmsData.seo.metaTitle = document.getElementById('seo-title-input').value;
    cmsData.seo.metaDescription = document.getElementById('seo-desc-input').value;
    cmsData.seo.metaKeywords = document.getElementById('seo-keywords-input').value;
    cmsData.seo.gaId = document.getElementById('seo-analytics-input').value;

    // Collect default language setting
    cmsData.activeLanguage = document.getElementById('lang-active-select').value;
    
    // Enable/disable languages
    const updateLanguageInList = (code, name, isChecked) => {
      const idx = cmsData.languages.findIndex(l => l.code === code);
      if (!isChecked && idx > -1) {
        cmsData.languages.splice(idx, 1);
      } else if (isChecked && idx === -1) {
        cmsData.languages.push({ code, name });
      }
    };

    updateLanguageInList('bn', 'বাংলা', document.getElementById('lang-enable-bn').checked);
    updateLanguageInList('es', 'Español', document.getElementById('lang-enable-es').checked);
    updateLanguageInList('da', 'Dansk', document.getElementById('lang-enable-da').checked);
    updateLanguageInList('it', 'Italiano', document.getElementById('lang-enable-it').checked);
    updateLanguageInList('pt', 'Português', document.getElementById('lang-enable-pt').checked);

    // Initialize newly enabled languages
    const targetLanguages = ['bn', 'es', 'da', 'it', 'pt'];
    targetLanguages.forEach(code => {
      if (cmsData.languages.some(l => l.code === code) && !cmsData.content[code]) {
        cmsData.content[code] = JSON.parse(JSON.stringify(cmsData.content['en']));
      }
    });

    // Post data to server
    const response = await secureFetch('/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cmsData)
    });
    
    const data = await response.json();
    if (response.ok && data.success) {
      showToast('CMS Configurations saved successfully!');
      isDirty = false;
      bootstrapDashboard();
    } else {
      throw new Error(data.error || 'Failed to save');
    }
  } catch (err) {
    console.error('Save error:', err);
    showToast('Failed to save website configurations.', true);
  }
}

// Check Submissions List from Database
async function fetchSubmissions() {
  const res = await secureFetch('/api/submissions');
  if (res.ok) {
    submissionsData = await res.json();
    document.getElementById('analytics-submissions-count').innerText = submissionsData.length;
    
    // Badge counter on sidebar
    const badge = document.getElementById('sub-badge');
    if (submissionsData.length > 0) {
      badge.innerText = submissionsData.length;
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }
    
    renderSubmissionsTable();
  }
}

// Render submissions rows
function renderSubmissionsTable() {
  const tbody = document.getElementById('submissions-table-body');
  tbody.innerHTML = '';
  
  if (submissionsData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748B;">No contact messages received yet.</td></tr>`;
    return;
  }
  
  submissionsData.forEach(sub => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${new Date(sub.timestamp).toLocaleString()}</td>
      <td style="font-weight:600; color:#FFFFFF;">${escapeHTML(sub.name)}</td>
      <td><a href="mailto:${sub.email}" style="color:#38BDF8;">${escapeHTML(sub.email)}</a></td>
      <td style="color:#E2E8F0;">${escapeHTML(sub.subject)}</td>
      <td style="max-width:300px; word-break:break-word; color:#94A3B8;">${escapeHTML(sub.message)}</td>
      <td>
        <button class="btn-delete-sub" onclick="deleteSubmission('${sub.id}')">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Delete submission
async function deleteSubmission(id) {
  if (!confirm('Are you sure you want to delete this message?')) return;
  try {
    const res = await secureFetch(`/api/submissions/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast('Submission deleted');
      fetchSubmissions();
    } else {
      throw new Error(data.error);
    }
  } catch (err) {
    showToast('Failed to delete submission.', true);
  }
}

// ----------------- Populate Data Methods -----------------

let currentCustomizingTheme = '';

function populateThemeTab() {
  const activeT = cmsData.activeTheme;
  document.querySelectorAll('.theme-card-option').forEach(card => {
    card.classList.remove('selected');
    const themeName = card.getAttribute('data-theme');
    if (themeName === activeT) {
      card.classList.add('selected');
    }
    
    card.onclick = () => {
      document.querySelectorAll('.theme-card-option').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      loadThemeCustomizerSettings(themeName);
      isDirty = true;
    };
  });

  // Selects
  document.getElementById('theme-scroll-anim').value = cmsData.interactivity.scrollAnimations.toString();
  document.getElementById('theme-parallax').value = cmsData.interactivity.parallaxEnabled.toString();

  // Load customizer settings for the current active theme
  loadThemeCustomizerSettings(activeT);
}

function loadThemeCustomizerSettings(themeName) {
  currentCustomizingTheme = themeName;
  const customizerCard = document.getElementById('theme-customizer-card');
  if (!customizerCard) return;
  
  customizerCard.style.display = 'block';
  document.getElementById('customize-theme-name').innerText = themeName.toUpperCase();
  
  const settings = cmsData.themeSettings[themeName];
  if (!settings) return;
  
  // Colors (ensure correct 7-character hex values)
  document.getElementById('theme-color-primary').value = fixHexColor(settings.colors.primary);
  document.getElementById('theme-color-secondary').value = fixHexColor(settings.colors.secondary);
  document.getElementById('theme-color-accent').value = fixHexColor(settings.colors.accent);
  document.getElementById('theme-color-text').value = fixHexColor(settings.colors.text);
  document.getElementById('theme-color-bg').value = fixHexColor(settings.colors.background);
  document.getElementById('theme-color-cardbg').value = fixHexColor(settings.colors.cardBg);
  document.getElementById('theme-color-border').value = fixHexColor(settings.colors.border);
  
  // Fonts
  document.getElementById('theme-font-heading').value = settings.typography.headingFont;
  document.getElementById('theme-font-body').value = settings.typography.bodyFont;
  
  // UI Styles
  document.getElementById('theme-border-radius').value = settings.ui.borderRadius;
  document.getElementById('theme-border-weight').value = settings.ui.borderWeight;
}

// Helper to ensure colors match color picker standard (e.g. 3-digit hex or shorthand like 'rgba' is converted to #ffffff)
function fixHexColor(colorStr) {
  if (!colorStr) return '#000000';
  if (colorStr.startsWith('#')) {
    if (colorStr.length === 4) {
      // #abc -> #aabbcc
      return '#' + colorStr[1] + colorStr[1] + colorStr[2] + colorStr[2] + colorStr[3] + colorStr[3];
    }
    if (colorStr.length === 7) return colorStr;
  }
  // Convert rgba / text to fallback
  if (colorStr.includes('rgba')) {
    // extract digits if needed, or return default
    return '#111827';
  }
  return '#ffffff';
}

function populateHeroAboutTab() {
  const curLang = editingLang;
  const langBlock = cmsData.content[curLang];

  document.getElementById('hero-edit-headline').value = langBlock.hero.headline;
  document.getElementById('hero-edit-subtext').value = langBlock.hero.subtext;
  document.getElementById('hero-edit-cta-text').value = langBlock.hero.ctaText;
  document.getElementById('hero-edit-cta-link').value = langBlock.hero.ctaLink;
  
  const titleSize = langBlock.hero.titleFontSize || (activeTheme === 'tech' ? '4.0' : '3.5');
  const subtextSize = langBlock.hero.subtextFontSize || '1.25';
  document.getElementById('hero-title-size').value = titleSize;
  document.getElementById('hero-title-size-val').innerText = titleSize + 'rem';
  document.getElementById('hero-subtext-size').value = subtextSize;
  document.getElementById('hero-subtext-size-val').innerText = subtextSize + 'rem';

  document.getElementById('hero-bg-type').value = langBlock.hero.backgroundType || 'gradient';
  document.getElementById('hero-bg-src').value = langBlock.hero.backgroundSrc || '';
  
  // Read array of background images or default to backgroundSrc
  heroBackgroundImages = langBlock.hero.backgroundImages || [];
  if (heroBackgroundImages.length === 0 && langBlock.hero.backgroundSrc) {
    heroBackgroundImages = [langBlock.hero.backgroundSrc];
  }
  
  renderHeroBgThumbnails();

  // About Content
  document.getElementById('about-edit-title').value = langBlock.aboutSection.title;
  document.getElementById('about-edit-subtitle').value = langBlock.aboutSection.subtitle;
  document.getElementById('about-edit-story-title').value = langBlock.aboutSection.storyTitle;
  document.getElementById('about-edit-story-content').value = langBlock.aboutSection.storyContent;
  
  if (langBlock.aboutSection.aboutImage) {
    document.getElementById('about-img-preview-wrap').style.display = 'flex';
    document.getElementById('about-img-preview-img').src = langBlock.aboutSection.aboutImage;
    document.getElementById('about-img-preview-url').innerText = langBlock.aboutSection.aboutImage;
  }

  // Render Stats CRUD List
  renderStatsCRUDList();

  // Team CRUD render list
  renderTeamCRUDList();
}

function renderHeroBgThumbnails() {
  const list = document.getElementById('hero-bg-images-list');
  const wrap = document.getElementById('hero-bg-preview-wrap');
  list.innerHTML = '';
  
  if (heroBackgroundImages.length === 0) {
    wrap.style.display = 'none';
    return;
  }
  
  wrap.style.display = 'flex';
  
  heroBackgroundImages.forEach((url, idx) => {
    const div = document.createElement('div');
    div.style.position = 'relative';
    div.style.border = '1px solid #334155';
    div.style.borderRadius = '4px';
    div.style.overflow = 'hidden';
    div.style.backgroundColor = '#0F172A';
    div.style.display = 'flex';
    div.style.flexDirection = 'column';
    div.style.alignItems = 'center';
    div.style.padding = '0.5rem';
    
    div.innerHTML = `
      <img src="${url}" style="width: 100%; height: 100px; object-fit: cover; border-radius: 2px;" alt="Hero background thumbnail">
      <div style="font-size: 0.7rem; color: #94A3B8; margin-top: 0.5rem; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; width: 100%; text-align: center;">${url.split('/').pop()}</div>
      <button type="button" onclick="deleteHeroBgImage(${idx})" style="position: absolute; top: 4px; right: 4px; background: rgba(239, 68, 68, 0.9); color: white; border: none; border-radius: 50%; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 12px; font-weight: bold;">&times;</button>
    `;
    list.appendChild(div);
  });
  
  // Keep the single backgroundSrc input synchronized with the first image for backwards compatibility
  document.getElementById('hero-bg-src').value = heroBackgroundImages[0] || '';
}

window.deleteHeroBgImage = function(index) {
  heroBackgroundImages.splice(index, 1);
  renderHeroBgThumbnails();
  isDirty = true;
};

function renderTeamCRUDList() {
  const curLang = editingLang;
  const teamList = cmsData.content[curLang].team || [];
  const wrap = document.getElementById('team-crud-list');
  wrap.innerHTML = '';
  
  teamList.forEach(member => {
    const item = document.createElement('div');
    item.className = 'crud-item';
    item.innerHTML = `
      <div class="crud-info">
        <img class="crud-thumb" src="${member.image}" alt="${member.name}" onerror="this.onerror=null; this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%2364748B%22><path d=%22M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z%22/></svg>';">
        <div class="crud-details">
          <h4>${escapeHTML(member.name)}</h4>
          <p>${escapeHTML(member.role)}</p>
        </div>
      </div>
      <div class="crud-actions">
        <button class="btn-edit-crud" onclick="editTeamMember('${member.id}')">Edit</button>
        <button class="btn-delete-crud" onclick="deleteTeamMember('${member.id}')">Delete</button>
      </div>
    `;
    wrap.appendChild(item);
  });

  document.getElementById('btn-add-team').onclick = () => openTeamModal();
}

function renderStatsCRUDList() {
  const curLang = editingLang;
  const statsList = cmsData.content[curLang].stats || [];
  const wrap = document.getElementById('stats-crud-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  
  statsList.forEach(st => {
    const item = document.createElement('div');
    item.className = 'crud-item';
    item.innerHTML = `
      <div class="crud-info">
        <div class="crud-thumb" style="color:#C5A880; font-weight:bold; font-size:1.1rem; display:flex; align-items:center; justify-content:center;">#</div>
        <div class="crud-details">
          <h4>${escapeHTML(st.value)}</h4>
          <p>${escapeHTML(st.label)}</p>
        </div>
      </div>
      <div class="crud-actions">
        <button class="btn-edit-crud" onclick="editStat('${st.id}')">Edit</button>
        <button class="btn-delete-crud" onclick="deleteStat('${st.id}')">Delete</button>
      </div>
    `;
    wrap.appendChild(item);
  });

  document.getElementById('btn-add-stat').onclick = () => openStatModal();
}

function openStatModal(stat = null) {
  const modal = document.getElementById('modal-stat');
  if (!modal) return;
  
  document.getElementById('stat-modal-id').value = stat ? stat.id : '';
  document.getElementById('stat-modal-val').value = stat ? stat.value : '';
  document.getElementById('stat-modal-lbl').value = stat ? stat.label : '';
  
  document.getElementById('modal-stat-title').innerText = stat ? 'Edit Stat Card' : 'Add New Stat';
  
  modal.classList.add('show');
  
  document.getElementById('btn-submit-stat-modal').onclick = () => {
    const id = document.getElementById('stat-modal-id').value;
    const value = document.getElementById('stat-modal-val').value;
    const label = document.getElementById('stat-modal-lbl').value;
    
    if (!value || !label) return showToast('Please enter both value and label', true);
    
    const curLang = editingLang;
    if (!cmsData.content[curLang].stats) {
      cmsData.content[curLang].stats = [];
    }
    const sList = cmsData.content[curLang].stats;
    
    if (id) {
      // Update
      const index = sList.findIndex(s => s.id === id);
      if (index > -1) {
        sList[index] = { id, value, label };
      }
    } else {
      // Add
      sList.push({
        id: 'st_' + Date.now(),
        value,
        label
      });
    }
    
    closeModal('modal-stat');
    renderStatsCRUDList();
    isDirty = true;
    showToast('Staged stat card update. Remember to Save All Changes.');
  };
}

window.editStat = function(id) {
  const curLang = editingLang;
  const stat = cmsData.content[curLang].stats.find(s => s.id === id);
  if (stat) openStatModal(stat);
};

window.deleteStat = function(id) {
  if (!confirm('Are you sure you want to delete this stat?')) return;
  const curLang = editingLang;
  const sList = cmsData.content[curLang].stats;
  cmsData.content[curLang].stats = sList.filter(s => s.id !== id);
  renderStatsCRUDList();
  isDirty = true;
  showToast('Stat card removed from staging.');
};

function populateServicesTab() {
  renderServicesCRUDList();
}

function renderServicesCRUDList() {
  const curLang = editingLang;
  const servicesList = cmsData.content[curLang].services || [];
  const wrap = document.getElementById('services-crud-list');
  wrap.innerHTML = '';
  
  servicesList.forEach(serv => {
    const item = document.createElement('div');
    item.className = 'crud-item';
    item.innerHTML = `
      <div class="crud-info">
        <div class="crud-thumb" style="color:#38BDF8; font-weight:bold; font-size:1.2rem;">${serv.icon[0].toUpperCase()}</div>
        <div class="crud-details">
          <h4>${escapeHTML(serv.title)}</h4>
          <p>${escapeHTML(serv.description)}</p>
        </div>
      </div>
      <div class="crud-actions">
        <button class="btn-edit-crud" onclick="editService('${serv.id}')">Edit</button>
        <button class="btn-delete-crud" onclick="deleteService('${serv.id}')">Delete</button>
      </div>
    `;
    wrap.appendChild(item);
  });

  document.getElementById('btn-add-service').onclick = () => openServiceModal();
}

const CORE_PORTFOLIO_CATEGORIES = ['KNIT', 'WOVEN', 'SWEATER'];
const CORE_PORTFOLIO_DEPARTMENTS = ['MEN’S', 'LADIES', 'KID’S'];

const DEFAULT_PORTFOLIO_DROPDOWNS = {
  itemNames: [
    'T-SHIRT',
    'SWEAT SHIRT',
    'HOODY',
    'FLEECE JACKET',
    'TRACK PANT',
    'POLO SHIRT',
    'TROUSERS',
    'OVERCOAT',
    'SHIRT',
    'SWEATER',
    'DRESS'
  ],
  departments: ['MEN’S', 'LADIES', 'KID’S'],
  categories: ['KNIT', 'WOVEN', 'SWEATER'],
  specifications: [
    '100% organic combed cotton polo shirt with customized print.',
    '100% Organic Combed Cotton, 180 GSM',
    '100% Cotton Single Jersey, 160 GSM',
    '98% Cotton 2% Elastane Stretch Denim, 12 oz',
    '80% Cotton 20% Polyester Fleece, 300 GSM',
    '100% Merino Wool Knit, 12GG'
  ]
};

function normalizeItemGroupKey(name) {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function stripDepartmentPrefix(raw) {
  return (raw || '')
    .trim()
    .replace(/^(men['’]?\s*s|mens|ladies|lady|women['’]?\s*s|womens|kid['’]?\s*s|kids)\s+/i, '')
    .trim();
}

function resolveProductItemName(port) {
  if (port.itemName && port.itemName.trim()) {
    return port.itemName.trim();
  }
  const rawTitle = (port.title || '').trim();
  if (rawTitle && !isLegacyDepartmentLabel(rawTitle)) {
    const stripped = stripDepartmentPrefix(rawTitle);
    return stripped || rawTitle;
  }
  return 'GENERAL ITEM';
}

function normalizePortfolioCategory(cat) {
  const raw = (cat || '').trim();
  if (!raw) return '';
  const cleaned = raw.toLowerCase().replace(/[’'`]/g, "'");
  if (cleaned === 'knit' || cleaned === 'knitwear') return 'KNIT';
  if (cleaned === 'woven') return 'WOVEN';
  if (cleaned === 'sweater' || cleaned === 'sweaters') return 'SWEATER';
  return raw;
}

function normalizePortfolioDepartment(dept) {
  const raw = (dept || '').trim();
  if (!raw) return '';
  const cleaned = raw.toLowerCase().replace(/[’'`]/g, "'");
  if (cleaned === "men's" || cleaned === 'mens' || cleaned === 'men') return 'MEN’S';
  if (cleaned === 'ladies' || cleaned === 'lady' || cleaned === "women's" || cleaned === 'womens' || cleaned === 'women') return 'LADIES';
  if (cleaned === "kid's" || cleaned === 'kids' || cleaned === 'kid' || cleaned === 'children') return 'KID’S';
  return raw;
}

function isLegacyDepartmentLabel(val) {
  return CORE_PORTFOLIO_DEPARTMENTS.includes(normalizePortfolioDepartment(val));
}

function detectDepartmentFromText(text) {
  const str = (text || '').trim();
  if (!str) return null;
  if (/\b(kid['’\s]?s?|child(ren)?|baby|infant|toddler|junior)\b/i.test(str)) return 'KID’S';
  if (/\b(lad(y|ies)|wom[ae]n['’\s]?s?|female|girl['’\s]?s?)\b/i.test(str)) return 'LADIES';
  if (/\b(m[ae]n['’\s]?s?|male|boy['’\s]?s?|gents?)\b/i.test(str)) return 'MEN’S';
  return null;
}

function detectCategoryFromText(text) {
  const str = (text || '').trim();
  if (!str) return null;
  if (/\b(sweater|cardigan|pullover|merino|wool|12gg|7gg|5gg|jacquard)\b/i.test(str)) return 'SWEATER';
  if (/\b(woven|denim|twill|poplin|linen|oxford|chino|overcoat)\b/i.test(str)) return 'WOVEN';
  if (/\b(knit|knitwear|jersey|fleece|terry|polo|t[\s-]?shirt|hoody|hoodie|sweat[\s-]?shirt|sewat|track[\s-]?pant|pique|rib|interlock)\b/i.test(str)) return 'KNIT';
  return null;
}

function dedupeStrings(arr) {
  const seen = new Set();
  const out = [];
  (arr || []).forEach(v => {
    const trimmed = (v || '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  });
  return out;
}

function ensurePortfolioDropdownOptions() {
  if (!cmsData) {
    return {
      itemNames: [...DEFAULT_PORTFOLIO_DROPDOWNS.itemNames],
      departments: [...CORE_PORTFOLIO_DEPARTMENTS],
      categories: [...CORE_PORTFOLIO_CATEGORIES],
      specifications: []
    };
  }
  const curLang = editingLang;
  const langBlock = (cmsData.content && cmsData.content[curLang]) || {};
  const portfolioList = langBlock.portfolio || [];

  const existingItemNames = portfolioList
    .map(p => resolveProductItemName(p))
    .filter(n => n && n !== 'GENERAL ITEM');

  if (!cmsData.portfolioDropdownOptions || typeof cmsData.portfolioDropdownOptions !== 'object') {
    cmsData.portfolioDropdownOptions = {
      itemNames: dedupeStrings([...existingItemNames, ...DEFAULT_PORTFOLIO_DROPDOWNS.itemNames]),
      departments: [...CORE_PORTFOLIO_DEPARTMENTS],
      categories: [...CORE_PORTFOLIO_CATEGORIES],
      specifications: dedupeStrings([
        ...portfolioList.map(p => p.description),
        ...DEFAULT_PORTFOLIO_DROPDOWNS.specifications
      ])
    };
  }

  const opts = cmsData.portfolioDropdownOptions;

  // Ensure Item Name options
  if (!Array.isArray(opts.itemNames) || opts.itemNames.length === 0) {
    opts.itemNames = dedupeStrings([...existingItemNames, ...DEFAULT_PORTFOLIO_DROPDOWNS.itemNames]);
  } else {
    opts.itemNames = dedupeStrings([...opts.itemNames, ...existingItemNames]);
  }

  // Ensure Department options (MEN’S, LADIES, KID’S)
  if (!Array.isArray(opts.departments) || opts.departments.length === 0) {
    opts.departments = [...CORE_PORTFOLIO_DEPARTMENTS];
  } else {
    opts.departments = dedupeStrings(opts.departments.map(normalizePortfolioDepartment));
  }

  // Ensure Category options (KNIT, WOVEN, SWEATER) — migrate away any legacy department names from categories
  const cleanedCats = Array.isArray(opts.categories)
    ? dedupeStrings(
        opts.categories
          .filter(c => !isLegacyDepartmentLabel(c))
          .map(normalizePortfolioCategory)
      )
    : [];
  const hasAllCore = CORE_PORTFOLIO_CATEGORIES.every(c =>
    cleanedCats.some(existing => existing.toLowerCase() === c.toLowerCase())
  );
  if (cleanedCats.length === 0 || (!opts.categorySchemaV2 && !hasAllCore)) {
    opts.categories = dedupeStrings([...CORE_PORTFOLIO_CATEGORIES, ...cleanedCats]);
    opts.categorySchemaV2 = true;
  } else {
    opts.categories = cleanedCats;
    opts.categorySchemaV2 = true;
  }

  // Ensure Specifications options keep all saved and existing product descriptions
  if (!Array.isArray(opts.specifications)) {
    opts.specifications = [...DEFAULT_PORTFOLIO_DROPDOWNS.specifications];
  }
  opts.specifications = dedupeStrings([...opts.specifications, ...portfolioList.map(p => p.description)]);

  return opts;
}

function syncPortfolioCategoriesToInput() {
  const curLang = editingLang;
  const opts = ensurePortfolioDropdownOptions();
  const langBlock = cmsData.content[curLang];
  const existingCats = langBlock.portfolioCategories || [];
  const allLabel = existingCats.find(c => c.toLowerCase() === 'all' || c === 'সব') || 'All';
  const merged = dedupeStrings([allLabel, ...opts.categories]);
  langBlock.portfolioCategories = merged;
  const input = document.getElementById('portfolio-categories-input');
  if (input) {
    input.value = merged.join(', ');
  }
}

function resolveProductCategory(port, activeCategories) {
  const normalizedCat = normalizePortfolioCategory(port.category);
  if (!isLegacyDepartmentLabel(normalizedCat)) {
    const exactActive = activeCategories.find(c => c.toLowerCase() === normalizedCat.toLowerCase());
    if (exactActive) return exactActive;
  }

  // Automatically place under KNIT / WOVEN / SWEATER if detected from title or specifications
  const detected = detectCategoryFromText(`${port.title || ''} ${port.description || ''}`);
  if (detected) {
    const matchedDetected = activeCategories.find(c => c.toLowerCase() === detected.toLowerCase());
    if (matchedDetected) return matchedDetected;
  }

  return isLegacyDepartmentLabel(normalizedCat) ? 'Uncategorized' : (normalizedCat || 'Uncategorized');
}

function resolveProductDepartment(port) {
  if (port.department) {
    return normalizePortfolioDepartment(port.department);
  }
  if (isLegacyDepartmentLabel(port.title)) {
    return normalizePortfolioDepartment(port.title);
  }
  if (isLegacyDepartmentLabel(port.category)) {
    return normalizePortfolioDepartment(port.category);
  }
  const detected = detectDepartmentFromText(`${port.title || ''} ${port.description || ''}`);
  if (detected) return detected;
  return CORE_PORTFOLIO_DEPARTMENTS[0];
}

function populatePortfolioTab() {
  const curLang = editingLang;
  const langBlock = cmsData.content[curLang];
  const opts = ensurePortfolioDropdownOptions();

  // Merge any custom non-legacy categories from content.json with KNIT, WOVEN, SWEATER
  const rawCats = (langBlock.portfolioCategories || []).map(c => c.trim()).filter(Boolean);
  const allLabel = rawCats.find(c => c.toLowerCase() === 'all' || c === 'সব') || 'All';
  const nonAllValid = dedupeStrings(
    rawCats
      .filter(c => c.toLowerCase() !== 'all' && c !== 'সব' && !isLegacyDepartmentLabel(c))
      .map(normalizePortfolioCategory)
  );
  const hasCore = CORE_PORTFOLIO_CATEGORIES.every(c =>
    nonAllValid.some(existing => existing.toLowerCase() === c.toLowerCase())
  );
  if (!hasCore) {
    opts.categories = dedupeStrings([...CORE_PORTFOLIO_CATEGORIES, ...nonAllValid]);
    langBlock.portfolioCategories = dedupeStrings([allLabel, ...opts.categories]);
  } else {
    opts.categories = nonAllValid;
    langBlock.portfolioCategories = dedupeStrings([allLabel, ...opts.categories]);
  }

  // Set categories text input
  const catInput = document.getElementById('portfolio-categories-input');
  catInput.value = langBlock.portfolioCategories.join(', ');

  if (!catInput.dataset.portfolioListenerAttached) {
    catInput.addEventListener('change', () => {
      const parsed = catInput.value
        .split(',')
        .map(c => c.trim())
        .filter(Boolean);
      const nonAll = dedupeStrings(
        parsed
          .filter(c => c.toLowerCase() !== 'all' && c !== 'সব')
          .map(normalizePortfolioCategory)
      );
      if (nonAll.length > 0) {
        ensurePortfolioDropdownOptions().categories = nonAll;
      }
      cmsData.content[editingLang].portfolioCategories = parsed.length > 0 ? parsed : ['All', ...CORE_PORTFOLIO_CATEGORIES];
      renderPortfolioCRUDList();
      isDirty = true;
    });
    catInput.dataset.portfolioListenerAttached = 'true';
  }

  renderPortfolioCRUDList();
}

function renderPortfolioCRUDList() {
  const curLang = editingLang;
  const portfolioList = cmsData.content[curLang].portfolio || [];
  const wrap = document.getElementById('portfolio-crud-list');
  if (!wrap) return;
  wrap.innerHTML = '';

  const opts = ensurePortfolioDropdownOptions();
  // Ensure KNIT, WOVEN, SWEATER appear in order first, followed by any custom categories
  const orderedCategories = dedupeStrings([
    ...CORE_PORTFOLIO_CATEGORIES.filter(c => opts.categories.some(oc => oc.toLowerCase() === c.toLowerCase())),
    ...opts.categories
  ]);
  const displayCategories = orderedCategories.length > 0 ? orderedCategories : [...CORE_PORTFOLIO_CATEGORIES];

  // Automatically group products under their matching category
  const grouped = new Map();
  displayCategories.forEach(cat => grouped.set(cat, []));
  const uncategorized = [];

  portfolioList.forEach(port => {
    const resolved = resolveProductCategory(port, displayCategories);
    if (grouped.has(resolved)) {
      grouped.get(resolved).push(port);
    } else {
      uncategorized.push(port);
    }
  });

  const renderProductRow = (port) => {
    const item = document.createElement('div');
    item.className = 'crud-item';
    const itemNameLabel = resolveProductItemName(port);
    const deptLabel = resolveProductDepartment(port);
    item.innerHTML = `
      <div class="crud-info">
        <img class="crud-thumb" src="${port.image}" alt="${escapeHTML(itemNameLabel)}" onerror="this.onerror=null; this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%2364748B%22><path d=%22M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zm-5.04-6.71l-2.75 3.54-1.96-2.36L6.5 17h11l-3.54-4.71z%22/></svg>';">
        <div class="crud-details">
          <div class="crud-title-row">
            <h4>${escapeHTML(itemNameLabel)}</h4>
            <span class="portfolio-dept-pill">${escapeHTML(deptLabel)}</span>
          </div>
          <p>${escapeHTML(port.description)}</p>
        </div>
      </div>
      <div class="crud-actions">
        <button type="button" class="btn-symbol btn-symbol-edit btn-symbol-sm" onclick="editPortfolioItem('${port.id}')" title="Edit Product" aria-label="Edit Product">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
        </button>
        <button type="button" class="btn-symbol btn-symbol-delete btn-symbol-sm" onclick="deletePortfolioItem('${port.id}')" title="Delete Product" aria-label="Delete Product">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
        </button>
      </div>
    `;
    return item;
  };

  const renderCategorySection = (categoryName, items, allowQuickAdd = true) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'portfolio-category-group';

    const headerEl = document.createElement('div');
    headerEl.className = 'portfolio-category-header';
    headerEl.innerHTML = `
      <div class="portfolio-category-header-left">
        <h4 class="portfolio-category-title">${escapeHTML(categoryName)}</h4>
        <span class="portfolio-category-badge">${items.length} ${items.length === 1 ? 'Product' : 'Products'}</span>
      </div>
    `;

    if (allowQuickAdd) {
      const quickAddBtn = document.createElement('button');
      quickAddBtn.type = 'button';
      quickAddBtn.className = 'btn-symbol btn-symbol-add btn-symbol-sm';
      quickAddBtn.title = `Add product to ${categoryName}`;
      quickAddBtn.setAttribute('aria-label', `Add product to ${categoryName}`);
      quickAddBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
      quickAddBtn.onclick = () => openPortfolioModal(null, categoryName);
      headerEl.appendChild(quickAddBtn);
    }

    const itemsWrap = document.createElement('div');
    itemsWrap.className = 'portfolio-category-items';

    if (items.length === 0) {
      itemsWrap.innerHTML = `<div class="portfolio-category-empty">No products under ${escapeHTML(categoryName)} yet.</div>`;
    } else {
      // Automatically sub-group products by Item Name (e.g., all T-SHIRT together, then SWEAT SHIRT together)
      const itemGroups = new Map();
      items.forEach(port => {
        const displayLabel = resolveProductItemName(port);
        const key = normalizeItemGroupKey(displayLabel) || 'general item';
        if (!itemGroups.has(key)) {
          itemGroups.set(key, { label: displayLabel.toUpperCase(), products: [] });
        }
        itemGroups.get(key).products.push(port);
      });

      const sortedItemGroups = Array.from(itemGroups.values()).sort((a, b) =>
        a.label.localeCompare(b.label)
      );

      sortedItemGroups.forEach(subGroup => {
        const subGroupEl = document.createElement('div');
        subGroupEl.className = 'portfolio-item-subgroup';

        const subHeader = document.createElement('div');
        subHeader.className = 'portfolio-item-subgroup-header';
        subHeader.innerHTML = `
          <div class="portfolio-item-subgroup-left">
            <span class="portfolio-item-subgroup-title">${escapeHTML(subGroup.label)}</span>
            <span class="portfolio-item-subgroup-count">${subGroup.products.length}</span>
          </div>
        `;

        if (allowQuickAdd) {
          const addSameItemBtn = document.createElement('button');
          addSameItemBtn.type = 'button';
          addSameItemBtn.className = 'btn-symbol btn-symbol-add btn-symbol-xs';
          addSameItemBtn.title = `Add another ${subGroup.label} in ${categoryName}`;
          addSameItemBtn.setAttribute('aria-label', `Add another ${subGroup.label} in ${categoryName}`);
          addSameItemBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
          addSameItemBtn.onclick = () => openPortfolioModal(null, categoryName, subGroup.label);
          subHeader.appendChild(addSameItemBtn);
        }

        const subList = document.createElement('div');
        subList.className = 'portfolio-item-subgroup-list';
        subGroup.products.forEach(port => subList.appendChild(renderProductRow(port)));

        subGroupEl.appendChild(subHeader);
        subGroupEl.appendChild(subList);
        itemsWrap.appendChild(subGroupEl);
      });
    }

    groupEl.appendChild(headerEl);
    groupEl.appendChild(itemsWrap);
    wrap.appendChild(groupEl);
  };

  grouped.forEach((items, categoryName) => {
    renderCategorySection(categoryName, items, true);
  });

  if (uncategorized.length > 0) {
    renderCategorySection('Other / Uncategorized', uncategorized, false);
  }

  document.getElementById('btn-add-portfolio').onclick = () => openPortfolioModal();
}

function populateContactTab() {
  const curLang = editingLang;
  const contact = cmsData.content[curLang].contactSection;
  
  document.getElementById('contact-edit-phone').value = contact.phoneDetail;
  document.getElementById('contact-edit-email').value = contact.emailDetail;
  document.getElementById('contact-edit-address').value = contact.addressDetail;
}

function populateSEOTab() {
  document.getElementById('seo-title-input').value = cmsData.seo.metaTitle;
  document.getElementById('seo-desc-input').value = cmsData.seo.metaDescription;
  document.getElementById('seo-keywords-input').value = cmsData.seo.metaKeywords;
  document.getElementById('seo-analytics-input').value = cmsData.seo.gaId || '';

  // Setup language dropdown options
  const activeSelect = document.getElementById('lang-active-select');
  activeSelect.innerHTML = '';
  
  cmsData.languages.forEach(l => {
    const opt = document.createElement('option');
    opt.value = l.code;
    opt.innerText = `${l.name} (${l.code.toUpperCase()})`;
    if (l.code === cmsData.activeLanguage) opt.selected = true;
    activeSelect.appendChild(opt);
  });

  // Bengali, Spanish, Danish, Italian, Portuguese enable status
  const hasBn = cmsData.languages.some(l => l.code === 'bn');
  document.getElementById('lang-enable-bn').checked = hasBn;

  const hasEs = cmsData.languages.some(l => l.code === 'es');
  document.getElementById('lang-enable-es').checked = hasEs;

  const hasDa = cmsData.languages.some(l => l.code === 'da');
  document.getElementById('lang-enable-da').checked = hasDa;

  const hasIt = cmsData.languages.some(l => l.code === 'it');
  document.getElementById('lang-enable-it').checked = hasIt;

  const hasPt = cmsData.languages.some(l => l.code === 'pt');
  document.getElementById('lang-enable-pt').checked = hasPt;
}

async function populateAccountTab() {
  try {
    const res = await secureFetch('/api/admin/username');
    if (res.ok) {
      const data = await res.json();
      document.getElementById('account-username').value = data.username;
    }
  } catch (err) {
    console.error('Failed to fetch admin username:', err);
  }

  const accountForm = document.getElementById('admin-account-form');
  if (accountForm && !accountForm.dataset.listenerAttached) {
    accountForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const username = document.getElementById('account-username').value.trim();
      const password = document.getElementById('account-password').value;
      const confirmPassword = document.getElementById('account-confirm-password').value;
      
      if (password !== confirmPassword) {
        showToast('Passwords do not match!', true);
        return;
      }
      
      try {
        const response = await secureFetch('/api/admin/credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        
        const data = await response.json();
        if (response.ok && data.success) {
          showToast('Admin credentials updated successfully!');
          // Clear password fields
          document.getElementById('account-password').value = '';
          document.getElementById('account-confirm-password').value = '';
        } else {
          throw new Error(data.error || 'Failed to update credentials');
        }
      } catch (err) {
        showToast(err.message, true);
      }
    });
    accountForm.dataset.listenerAttached = 'true';
  }
}

// ----------------- File Upload Logic -----------------

function setupPreviewUpdateListener(inputId, wrapId, imgId, urlId) {
  const inputEl = document.getElementById(inputId);
  if (!inputEl) return;
  if (inputEl.dataset.previewListenerAttached) return;
  inputEl.dataset.previewListenerAttached = 'true';
  
  const updatePreview = () => {
    const val = inputEl.value.trim();
    const wrap = document.getElementById(wrapId);
    const img = document.getElementById(imgId);
    const url = document.getElementById(urlId);
    if (val) {
      if (wrap) wrap.style.display = 'flex';
      if (img) img.src = val;
      if (url) url.innerText = val;
    } else {
      if (wrap) wrap.style.display = 'none';
      if (img) img.src = '';
      if (url) url.innerText = '';
    }
  };
  inputEl.addEventListener('input', updatePreview);
  inputEl.addEventListener('change', updatePreview);
}

function setupUploadZone(zoneId, fileInputId, urlFieldId, previewWrapId, previewImgId, previewUrlId) {
  const zone = document.getElementById(zoneId);
  const fileInput = document.getElementById(fileInputId);
  if (!zone || !fileInput) return;
  
  if (zone.dataset.listenerAttached) return;
  zone.dataset.listenerAttached = 'true';
  
  zone.addEventListener('click', (e) => {
    if (e.target !== fileInput) {
      fileInput.click();
    }
  });
  
  fileInput.addEventListener('click', (e) => {
    e.stopPropagation();
  });
  
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.style.borderColor = '#38BDF8';
  });
  
  zone.addEventListener('dragleave', () => {
    zone.style.borderColor = '#334155';
  });
  
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.style.borderColor = '#334155';
    if (e.dataTransfer.files.length) {
      handleFilesUpload(e.dataTransfer.files, fileInput.multiple, urlFieldId, previewWrapId, previewImgId, previewUrlId);
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) {
      handleFilesUpload(fileInput.files, fileInput.multiple, urlFieldId, previewWrapId, previewImgId, previewUrlId);
      fileInput.value = ''; // Reset input to allow choosing same file multiple times
    }
  });
}

async function handleFilesUpload(files, isMultiple, urlFieldId, previewWrapId, previewImgId, previewUrlId) {
  if (isMultiple) {
    showToast(`Uploading ${files.length} asset(s)...`);
    
    let successCount = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const formData = new FormData();
      formData.append('file', file);
      
      try {
        const res = await secureFetch('/api/upload', {
          method: 'POST',
          body: formData
        });
        const data = await res.ok ? await res.json() : null;
        if (data && data.success) {
          successCount++;
          if (urlFieldId === 'hero-bg-src') {
            heroBackgroundImages.push(data.fileUrl);
          }
        }
      } catch (err) {
        console.error('File upload error:', err);
      }
    }
    
    if (successCount > 0) {
      showToast(`Successfully uploaded ${successCount} image(s)!`);
      if (urlFieldId === 'hero-bg-src') {
        renderHeroBgThumbnails();
      }
      isDirty = true;
    } else {
      showToast('All uploads failed. Please try again.', true);
    }
  } else {
    // Single file upload
    const file = files[0];
    const formData = new FormData();
    formData.append('file', file);
    
    showToast('Uploading asset file...');
    
    try {
      const res = await secureFetch('/api/upload', {
        method: 'POST',
        body: formData
      });
      
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('Asset uploaded successfully!');
        
        if (urlFieldId) {
          document.getElementById(urlFieldId).value = data.fileUrl;
        }
        
        if (previewWrapId) document.getElementById(previewWrapId).style.display = 'flex';
        if (previewImgId) document.getElementById(previewImgId).src = data.fileUrl;
        if (previewUrlId) document.getElementById(previewUrlId).innerText = data.fileUrl;
        isDirty = true;
      } else {
        throw new Error(data.error || 'Upload error');
      }
    } catch (err) {
      showToast('Upload failed. Please try again.', true);
    }
  }
}

// ----------------- CRUD Item Details Operations -----------------

// Services CRUD Modals
function openServiceModal(service = null) {
  const modal = document.getElementById('modal-service');
  document.getElementById('service-modal-id').value = service ? service.id : '';
  document.getElementById('service-modal-title').value = service ? service.title : '';
  document.getElementById('service-modal-desc').value = service ? service.description : '';
  document.getElementById('service-modal-icon').value = service ? service.icon : 'layers';
  
  document.getElementById('modal-service-title').innerText = service ? 'Edit Service Card' : 'Add New Service';
  
  modal.classList.add('show');
  
  // Submit btn click binding
  document.getElementById('btn-submit-service-modal').onclick = () => {
    const id = document.getElementById('service-modal-id').value;
    const title = document.getElementById('service-modal-title').value;
    const description = document.getElementById('service-modal-desc').value;
    const icon = document.getElementById('service-modal-icon').value;
    
    if (!title || !description) return showToast('Please enter title and description', true);
    
    const curLang = editingLang;
    const sList = cmsData.content[curLang].services;
    
    if (id) {
      // Update
      const index = sList.findIndex(s => s.id === id);
      if (index > -1) {
        sList[index] = { id, title, description, icon };
      }
    } else {
      // Add
      sList.push({
        id: 's_' + Date.now(),
        title,
        description,
        icon
      });
    }
    
    closeModal('modal-service');
    renderServicesCRUDList();
    isDirty = true;
    showToast('Service card updated in staging. Remember to Save All Changes.');
  };
}

window.editService = function(id) {
  const curLang = editingLang;
  const service = cmsData.content[curLang].services.find(s => s.id === id);
  if (service) openServiceModal(service);
};

window.deleteService = function(id) {
  if (!confirm('Are you sure you want to delete this service?')) return;
  const curLang = editingLang;
  const sList = cmsData.content[curLang].services;
  cmsData.content[curLang].services = sList.filter(s => s.id !== id);
  renderServicesCRUDList();
  isDirty = true;
  showToast('Service card deleted from staging.');
};

// Portfolio Managed Dropdown Helpers
const PORTFOLIO_FIELD_SELECT_MAP = {
  itemNames: 'portfolio-modal-item-name',
  departments: 'portfolio-modal-title',
  categories: 'portfolio-modal-cat',
  specifications: 'portfolio-modal-desc'
};

let portfolioCategoryManuallyChosen = false;

function populatePortfolioFieldDropdown(fieldKey, selectedValue = '') {
  const selectEl = document.getElementById(PORTFOLIO_FIELD_SELECT_MAP[fieldKey]);
  if (!selectEl) return;

  const opts = ensurePortfolioDropdownOptions();
  let list = opts[fieldKey] || [];

  let targetVal = (selectedValue || '').trim();
  if (fieldKey === 'categories') targetVal = normalizePortfolioCategory(targetVal);
  if (fieldKey === 'departments') targetVal = normalizePortfolioDepartment(targetVal);

  if (targetVal && !list.some(v => v.toLowerCase() === targetVal.toLowerCase())) {
    list.push(targetVal);
    opts[fieldKey] = dedupeStrings(list);
    list = opts[fieldKey];
  }

  selectEl.innerHTML = '';
  if (list.length === 0) {
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.innerText = '-- Click + to add an option --';
    selectEl.appendChild(emptyOpt);
  } else {
    list.forEach(val => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.innerText = val;
      selectEl.appendChild(opt);
    });
  }

  if (targetVal) {
    const matched = list.find(v => v.toLowerCase() === targetVal.toLowerCase());
    if (matched) selectEl.value = matched;
  }
}

function hideAllPortfolioInlineEditors() {
  document.querySelectorAll('#modal-portfolio .dropdown-inline-editor').forEach(el => {
    el.style.display = 'none';
    el.dataset.mode = '';
    el.dataset.originalValue = '';
  });
}

function setupPortfolioDropdownSymbolActions() {
  const modal = document.getElementById('modal-portfolio');
  if (!modal || modal.dataset.symbolActionsBound) return;
  modal.dataset.symbolActionsBound = 'true';

  const itemNameSelect = document.getElementById('portfolio-modal-item-name');
  const catSelect = document.getElementById('portfolio-modal-cat');
  const descSelect = document.getElementById('portfolio-modal-desc');

  if (catSelect) {
    catSelect.addEventListener('change', () => {
      portfolioCategoryManuallyChosen = true;
    });
  }

  const tryAutoSelectCategory = () => {
    if (portfolioCategoryManuallyChosen) return;
    const combined = `${itemNameSelect ? itemNameSelect.value : ''} ${descSelect ? descSelect.value : ''}`;
    const detected = detectCategoryFromText(combined);
    if (detected && catSelect) {
      const opts = ensurePortfolioDropdownOptions().categories;
      const matched = opts.find(c => c.toLowerCase() === detected.toLowerCase());
      if (matched) catSelect.value = matched;
    }
  };

  if (itemNameSelect) itemNameSelect.addEventListener('change', tryAutoSelectCategory);
  if (descSelect) descSelect.addEventListener('change', tryAutoSelectCategory);

  // Wire Add / Edit / Delete symbol buttons
  modal.querySelectorAll('.btn-symbol[data-field][data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const fieldKey = btn.getAttribute('data-field');
      const action = btn.getAttribute('data-action');
      const selectEl = document.getElementById(PORTFOLIO_FIELD_SELECT_MAP[fieldKey]);
      const editorEl = document.getElementById(`inline-editor-${fieldKey}`);
      const opts = ensurePortfolioDropdownOptions();

      if (!selectEl || !editorEl) return;

      if (action === 'add') {
        hideAllPortfolioInlineEditors();
        editorEl.style.display = 'flex';
        editorEl.dataset.mode = 'add';
        editorEl.dataset.originalValue = '';
        const input = editorEl.querySelector('.inline-editor-input');
        input.value = '';
        input.focus();
      } else if (action === 'edit') {
        const currentVal = selectEl.value;
        if (!currentVal) {
          showToast('No option selected to edit.', true);
          return;
        }
        hideAllPortfolioInlineEditors();
        editorEl.style.display = 'flex';
        editorEl.dataset.mode = 'edit';
        editorEl.dataset.originalValue = currentVal;
        const input = editorEl.querySelector('.inline-editor-input');
        input.value = currentVal;
        input.focus();
        input.select();
      } else if (action === 'delete') {
        const currentVal = selectEl.value;
        if (!currentVal) {
          showToast('No option selected to delete.', true);
          return;
        }
        if (fieldKey === 'categories' && opts.categories.length <= 1) {
          showToast('At least one category must remain.', true);
          return;
        }
        if (fieldKey === 'departments' && opts.departments.length <= 1) {
          showToast('At least one department must remain.', true);
          return;
        }
        if (fieldKey === 'itemNames' && opts.itemNames.length <= 1) {
          showToast('At least one item name must remain.', true);
          return;
        }
        if (!confirm(`Delete "${currentVal}" from the dropdown list?`)) return;

        opts[fieldKey] = opts[fieldKey].filter(v => v.toLowerCase() !== currentVal.toLowerCase());
        populatePortfolioFieldDropdown(fieldKey);
        if (fieldKey === 'categories') {
          syncPortfolioCategoriesToInput();
          renderPortfolioCRUDList();
        }
        isDirty = true;
        showToast(`Removed "${currentVal}" from list.`);
      }
    });
  });

  // Wire Confirm & Cancel buttons in each inline editor
  Object.keys(PORTFOLIO_FIELD_SELECT_MAP).forEach(fieldKey => {
    const editorEl = document.getElementById(`inline-editor-${fieldKey}`);
    if (!editorEl) return;
    const input = editorEl.querySelector('.inline-editor-input');
    const confirmBtn = editorEl.querySelector('.btn-symbol-confirm');
    const cancelBtn = editorEl.querySelector('.btn-symbol-cancel');

    const commitInlineEdit = () => {
      const mode = editorEl.dataset.mode;
      const originalValue = editorEl.dataset.originalValue || '';
      let newVal = input.value.trim();
      if (!newVal) {
        showToast('Please enter a value.', true);
        input.focus();
        return;
      }

      if (fieldKey === 'categories') {
        newVal = normalizePortfolioCategory(newVal);
      } else if (fieldKey === 'departments') {
        newVal = normalizePortfolioDepartment(newVal);
      }

      const opts = ensurePortfolioDropdownOptions();
      const list = opts[fieldKey];

      if (mode === 'add') {
        if (!list.some(v => v.toLowerCase() === newVal.toLowerCase())) {
          list.push(newVal);
        }
        opts[fieldKey] = dedupeStrings(list);
        populatePortfolioFieldDropdown(fieldKey, newVal);
        if (fieldKey === 'categories') {
          syncPortfolioCategoriesToInput();
          renderPortfolioCRUDList();
          portfolioCategoryManuallyChosen = true;
        } else if (fieldKey === 'itemNames' || fieldKey === 'specifications') {
          tryAutoSelectCategory();
        }
        showToast(`Added "${newVal}" to dropdown.`);
      } else if (mode === 'edit') {
        const idx = list.findIndex(v => v.toLowerCase() === originalValue.toLowerCase());
        if (idx > -1) {
          list[idx] = newVal;
        } else {
          list.push(newVal);
        }
        opts[fieldKey] = dedupeStrings(list);

        // If a category or itemName was renamed, update matching products so groups stay consistent
        if (fieldKey === 'categories' && originalValue && originalValue.toLowerCase() !== newVal.toLowerCase()) {
          const curPortfolio = cmsData.content[editingLang].portfolio || [];
          curPortfolio.forEach(p => {
            if ((p.category || '').toLowerCase() === originalValue.toLowerCase()) {
              p.category = newVal;
            }
          });
          syncPortfolioCategoriesToInput();
          renderPortfolioCRUDList();
        } else if (fieldKey === 'itemNames' && originalValue && originalValue.toLowerCase() !== newVal.toLowerCase()) {
          const curPortfolio = cmsData.content[editingLang].portfolio || [];
          curPortfolio.forEach(p => {
            if (normalizeItemGroupKey(resolveProductItemName(p)) === normalizeItemGroupKey(originalValue)) {
              p.itemName = newVal;
              p.title = newVal;
            }
          });
          renderPortfolioCRUDList();
        }

        populatePortfolioFieldDropdown(fieldKey, newVal);
        showToast(`Updated option to "${newVal}".`);
      }

      isDirty = true;
      hideAllPortfolioInlineEditors();
    };

    confirmBtn.addEventListener('click', commitInlineEdit);
    cancelBtn.addEventListener('click', hideAllPortfolioInlineEditors);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitInlineEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        hideAllPortfolioInlineEditors();
      }
    });
  });
}

// Portfolio CRUD Modals
function openPortfolioModal(item = null, presetCategory = null, presetItemName = null) {
  const modal = document.getElementById('modal-portfolio');
  const curLang = editingLang;

  setupPortfolioDropdownSymbolActions();
  hideAllPortfolioInlineEditors();

  const opts = ensurePortfolioDropdownOptions();
  const initialItemName = item
    ? resolveProductItemName(item)
    : (presetItemName || opts.itemNames[0] || 'T-SHIRT');
  const initialCategory = item
    ? resolveProductCategory(item, opts.categories)
    : (presetCategory || opts.categories[0] || 'KNIT');
  const safeInitialCategory = initialCategory === 'Uncategorized' ? (opts.categories[0] || 'KNIT') : initialCategory;
  const initialDepartment = item
    ? resolveProductDepartment(item)
    : (opts.departments[0] || 'MEN’S');

  portfolioCategoryManuallyChosen = Boolean(item || presetCategory);

  populatePortfolioFieldDropdown('itemNames', initialItemName);
  populatePortfolioFieldDropdown('departments', initialDepartment);
  populatePortfolioFieldDropdown('categories', safeInitialCategory);
  populatePortfolioFieldDropdown('specifications', item ? item.description : '');

  document.getElementById('portfolio-modal-id').value = item ? item.id : '';
  document.getElementById('portfolio-modal-url').value = item ? item.image : '';

  if (item && item.image) {
    document.getElementById('portfolio-modal-preview-wrap').style.display = 'flex';
    document.getElementById('portfolio-modal-preview-img').src = item.image;
    document.getElementById('portfolio-modal-preview-url').innerText = item.image;
  } else {
    document.getElementById('portfolio-modal-preview-wrap').style.display = 'none';
  }

  document.getElementById('modal-portfolio-title').innerText = item ? 'Edit Portfolio Product' : 'Add Gallery Product';
  modal.classList.add('show');

  document.getElementById('btn-submit-portfolio-modal').onclick = () => {
    const id = document.getElementById('portfolio-modal-id').value;
    const itemName = (document.getElementById('portfolio-modal-item-name').value || '').trim();
    const department = normalizePortfolioDepartment(document.getElementById('portfolio-modal-title').value);
    const category = normalizePortfolioCategory(document.getElementById('portfolio-modal-cat').value);
    const description = document.getElementById('portfolio-modal-desc').value;
    const image = document.getElementById('portfolio-modal-url').value || 'data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%2364748B%22><path d=%22M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zm-5.04-6.71l-2.75 3.54-1.96-2.36L6.5 17h11l-3.54-4.71z%22/></svg>';

    if (!itemName || !department || !description || !category) return showToast('All fields are required', true);

    const pList = cmsData.content[curLang].portfolio;

    if (id) {
      const index = pList.findIndex(p => p.id === id);
      if (index > -1) {
        pList[index] = { id, title: itemName, itemName, department, category, description, image, link: '#' };
      }
    } else {
      pList.push({
        id: 'p_' + Date.now(),
        title: itemName,
        itemName,
        department,
        category,
        description,
        image,
        link: '#'
      });
    }

    syncPortfolioCategoriesToInput();
    closeModal('modal-portfolio');
    renderPortfolioCRUDList();
    isDirty = true;
    showToast(`${itemName} (${department}) grouped under ${category}. Remember to Save All Changes.`);
  };
}

window.editPortfolioItem = function(id) {
  const curLang = editingLang;
  const item = cmsData.content[curLang].portfolio.find(p => p.id === id);
  if (item) openPortfolioModal(item);
};

window.deletePortfolioItem = function(id) {
  if (!confirm('Are you sure you want to delete this product?')) return;
  const curLang = editingLang;
  const pList = cmsData.content[curLang].portfolio;
  cmsData.content[curLang].portfolio = pList.filter(p => p.id !== id);
  renderPortfolioCRUDList();
  isDirty = true;
  showToast('Portfolio product deleted from staging.');
};

// Team CRUD Modals
function openTeamModal(member = null) {
  const modal = document.getElementById('modal-team');
  document.getElementById('team-modal-id').value = member ? member.id : '';
  document.getElementById('team-modal-name').value = member ? member.name : '';
  document.getElementById('team-modal-role').value = member ? member.role : '';
  document.getElementById('team-modal-linkedin').value = member ? member.linkedin : 'https://linkedin.com';
  document.getElementById('team-modal-email').value = member ? member.email : '';
  document.getElementById('team-modal-img').value = member ? member.image : '';

  if (member && member.image) {
    document.getElementById('team-modal-preview-wrap').style.display = 'flex';
    document.getElementById('team-modal-preview-img').src = member.image;
    document.getElementById('team-modal-preview-url').innerText = member.image;
  } else {
    document.getElementById('team-modal-preview-wrap').style.display = 'none';
  }

  document.getElementById('modal-team-title').innerText = member ? 'Edit Leadership Profile' : 'Add New Leader';
  modal.classList.add('show');

  document.getElementById('btn-submit-team-modal').onclick = () => {
    const id = document.getElementById('team-modal-id').value;
    const name = document.getElementById('team-modal-name').value;
    const role = document.getElementById('team-modal-role').value;
    const linkedin = document.getElementById('team-modal-linkedin').value;
    const email = document.getElementById('team-modal-email').value;
    const image = document.getElementById('team-modal-img').value || 'data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%2364748B%22><path d=%22M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z%22/></svg>';

    if (!name || !role) return showToast('Please supply name and role designation', true);

    const curLang = editingLang;
    const tList = cmsData.content[curLang].team;

    if (id) {
      const index = tList.findIndex(t => t.id === id);
      if (index > -1) {
        tList[index] = { id, name, role, linkedin, email, image };
      }
      // Replicate image, email, and linkedin updates to all other languages
      Object.keys(cmsData.content).forEach(lang => {
        if (lang !== curLang) {
          if (!cmsData.content[lang].team) cmsData.content[lang].team = [];
          const otherList = cmsData.content[lang].team;
          const otherIndex = otherList.findIndex(t => t.id === id);
          if (otherIndex > -1) {
            otherList[otherIndex].image = image;
            otherList[otherIndex].email = email;
            otherList[otherIndex].linkedin = linkedin;
          } else {
            otherList.push({ id, name, role, linkedin, email, image });
          }
        }
      });
    } else {
      const newId = 't_' + Date.now();
      tList.push({ id: newId, name, role, linkedin, email, image });
      // Replicate new team member to all other languages
      Object.keys(cmsData.content).forEach(lang => {
        if (lang !== curLang) {
          if (!cmsData.content[lang].team) cmsData.content[lang].team = [];
          cmsData.content[lang].team.push({ id: newId, name, role, linkedin, email, image });
        }
      });
    }

    closeModal('modal-team');
    renderTeamCRUDList();
    isDirty = true;
    showToast('Team member updated in staging.');
  };
}

window.editTeamMember = function(id) {
  const curLang = editingLang;
  const member = cmsData.content[curLang].team.find(t => t.id === id);
  if (member) openTeamModal(member);
};

window.deleteTeamMember = function(id) {
  if (!confirm('Are you sure you want to remove this team member?')) return;
  const curLang = editingLang;
  const tList = cmsData.content[curLang].team;
  cmsData.content[curLang].team = tList.filter(t => t.id !== id);
  // Replicate deletion to all other languages
  Object.keys(cmsData.content).forEach(lang => {
    if (lang !== curLang && cmsData.content[lang].team) {
      cmsData.content[lang].team = cmsData.content[lang].team.filter(t => t.id !== id);
    }
  });
  renderTeamCRUDList();
  isDirty = true;
  showToast('Team member removed from staging.');
};

window.closeModal = function(id) {
  document.getElementById(id).classList.remove('show');
};

// ----------------- Draw Graphs & Charts -----// ----------------- Real Analytics & Dynamic Charts -----------------

let liveAnalyticsData = null;

async function loadDashboardAnalytics() {
  const token = localStorage.getItem('togatex_admin_token');
  if (token) {
    try {
      const res = await secureFetch('/api/analytics');
      if (res && res.ok) {
        liveAnalyticsData = await res.json();
      }
    } catch (err) {
      console.warn('Could not fetch analytics:', err);
    }
  }

  updateDashboardKPIs();
  renderAnalyticsCharts();
}

function updateDashboardKPIs() {
  // 1. Total Real Page Views
  const viewsEl = document.getElementById('analytics-total-views');
  if (viewsEl) {
    const totalViews = liveAnalyticsData ? (liveAnalyticsData.totalViews || 0) : 0;
    viewsEl.innerText = Number(totalViews).toLocaleString();
  }

  // 2. Total Unique Visitors
  const visitorsEl = document.getElementById('analytics-unique-visitors');
  if (visitorsEl) {
    const totalVisitors = liveAnalyticsData ? (liveAnalyticsData.totalVisitors || 0) : 0;
    visitorsEl.innerText = Number(totalVisitors).toLocaleString();
  }

  // 3. Contact Inquiries (from submissions.json)
  const submissionsEl = document.getElementById('analytics-submissions-count');
  const submissionsTrend = document.getElementById('submissions-trend');
  if (submissionsEl) {
    const subCount = Array.isArray(submissionsData) ? submissionsData.length : 0;
    submissionsEl.innerText = Number(subCount).toLocaleString();
    if (submissionsTrend) {
      submissionsTrend.innerText = subCount === 1 ? '● 1 active submission' : `● ${subCount} active submissions`;
    }
  }

  // 4. Published Portfolio Items (from active CMS content)
  const portfolioEl = document.getElementById('analytics-portfolio-count');
  const portfolioSubtext = document.getElementById('portfolio-subtext');
  if (portfolioEl && cmsData) {
    const lang = editingLang || cmsData.activeLanguage || 'en';
    const items = (cmsData.content && cmsData.content[lang] && cmsData.content[lang].portfolio) || [];
    portfolioEl.innerText = `${items.length} Products`;

    const catSet = new Set(items.map(i => i.category || 'General'));
    if (portfolioSubtext) {
      portfolioSubtext.innerText = `● Across ${catSet.size} categories`;
    }
  }
}

function renderAnalyticsCharts() {
  const trafficCanvas = document.getElementById('trafficChart');
  const catCanvas = document.getElementById('categoriesChart');
  if (!trafficCanvas || !catCanvas) return;

  if (trafficChart) {
    try { trafficChart.destroy(); } catch (e) {}
  }
  if (categoriesChart) {
    try { categoriesChart.destroy(); } catch (e) {}
  }

  // 1. Real Visitor Trend Line Chart (Last 7 Days)
  let labels = [];
  let viewsData = [];
  let visitorsData = [];

  if (liveAnalyticsData && Array.isArray(liveAnalyticsData.dailyTrend) && liveAnalyticsData.dailyTrend.length > 0) {
    labels = liveAnalyticsData.dailyTrend.map(d => d.label);
    viewsData = liveAnalyticsData.dailyTrend.map(d => d.views);
    visitorsData = liveAnalyticsData.dailyTrend.map(d => d.visitors);
  } else {
    // 7-day fallback labels
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
      viewsData.push(0);
      visitorsData.push(0);
    }
  }

  trafficChart = new Chart(trafficCanvas, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Page Views',
        data: viewsData,
        borderColor: '#38BDF8',
        backgroundColor: 'rgba(56, 189, 248, 0.12)',
        tension: 0.35,
        fill: true,
        pointBackgroundColor: '#38BDF8',
        pointRadius: 4,
        pointHoverRadius: 6
      }, {
        label: 'Unique Visitors',
        data: visitorsData,
        borderColor: '#A855F7',
        backgroundColor: 'rgba(168, 85, 247, 0.08)',
        tension: 0.35,
        fill: false,
        pointBackgroundColor: '#A855F7',
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#94A3B8' } },
        tooltip: {
          backgroundColor: '#1E293B',
          titleColor: '#FFFFFF',
          bodyColor: '#E2E8F0',
          borderColor: '#475569',
          borderWidth: 1
        }
      },
      scales: {
        x: { 
          grid: { color: 'rgba(51, 65, 85, 0.5)' }, 
          ticks: { color: '#94A3B8' } 
        },
        y: { 
          beginAtZero: true,
          grid: { color: 'rgba(51, 65, 85, 0.5)' }, 
          ticks: { 
            color: '#94A3B8',
            precision: 0
          } 
        }
      }
    }
  });

  // 2. Real Portfolio Categories Doughnut Chart (Dynamic from CMS)
  const lang = editingLang || (cmsData && cmsData.activeLanguage) || 'en';
  const portfolioItems = (cmsData && cmsData.content && cmsData.content[lang] && cmsData.content[lang].portfolio) || [];
  
  const categoryCounts = {};
  portfolioItems.forEach(item => {
    const cat = (item.category || 'Uncategorized').trim();
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  });

  const catLabels = Object.keys(categoryCounts);
  const catData = Object.values(categoryCounts);

  const colors = [
    '#38BDF8', '#34D399', '#FBBF24', '#F87171',
    '#A855F7', '#EC4899', '#6366F1', '#14B8A6'
  ];

  categoriesChart = new Chart(catCanvas, {
    type: 'doughnut',
    data: {
      labels: catLabels.length > 0 ? catLabels : ['Empty Catalog'],
      datasets: [{
        data: catData.length > 0 ? catData : [1],
        backgroundColor: catLabels.length > 0 ? colors.slice(0, catLabels.length) : ['#475569'],
        borderWidth: 2,
        borderColor: '#1E293B'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: { color: '#94A3B8', boxWidth: 14 }
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              const count = context.raw || 0;
              const total = catData.reduce((a, b) => a + b, 0);
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return ` ${context.label}: ${count} item${count > 1 ? 's' : ''} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

// ----------------- Utilities -----------------

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast-message');
  toast.innerText = message;
  toast.className = 'toast-msg';
  if (isError) toast.classList.add('error');
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

function populateNavbarTab() {
  const curLang = editingLang;
  const header = cmsData.content[curLang].header;

  document.getElementById('logo-type').value = header.logoType || 'text';
  document.getElementById('logo-text-input').value = header.logoText || '';
  document.getElementById('logo-image-url').value = header.logoImg || '';
  document.getElementById('logo-height-input').value = header.logoHeight || '45';
  
  if (header.logoImg) {
    document.getElementById('logo-img-preview-wrap').style.display = 'flex';
    document.getElementById('logo-img-preview-img').src = header.logoImg;
    document.getElementById('logo-img-preview-url').innerText = header.logoImg;
  } else {
    document.getElementById('logo-img-preview-wrap').style.display = 'none';
  }

  // Toggles text vs image logo edit blocks
  toggleLogoInputs(header.logoType || 'text');

  // Populate nav menu inputs
  document.getElementById('nav-home-text').value = header.navHome || '';
  document.getElementById('nav-home-link').value = header.navHomeLink || '';
  
  document.getElementById('nav-services-text').value = header.navServices || '';
  document.getElementById('nav-services-link').value = header.navServicesLink || '';
  
  document.getElementById('nav-about-text').value = header.navAbout || '';
  document.getElementById('nav-about-link').value = header.navAboutLink || '';
  
  document.getElementById('nav-portfolio-text').value = header.navPortfolio || '';
  document.getElementById('nav-portfolio-link').value = header.navPortfolioLink || '';
  
  document.getElementById('nav-contact-text').value = header.navContact || '';
  document.getElementById('nav-contact-link').value = header.navContactLink || '';
  
  document.getElementById('nav-admin-text').value = header.navAdmin || '';
}

function toggleLogoInputs(type) {
  const logoTextGroup = document.getElementById('logo-text-group');
  const logoImageUrlGroup = document.getElementById('logo-image-url-group');
  const logoImageUploadGroup = document.getElementById('logo-image-upload-group');
  const logoHeightGroup = document.getElementById('logo-height-group');
  
  if (type === 'image') {
    logoTextGroup.style.display = 'none';
    logoImageUrlGroup.style.display = 'flex';
    logoImageUploadGroup.style.display = 'flex';
    if (logoHeightGroup) logoHeightGroup.style.display = 'flex';
  } else {
    logoTextGroup.style.display = 'flex';
    logoImageUrlGroup.style.display = 'none';
    logoImageUploadGroup.style.display = 'none';
    if (logoHeightGroup) logoHeightGroup.style.display = 'none';
  }
}

function populateLayoutTab() {
  if (!cmsData || !cmsData.layout) return;
  
  const layout = cmsData.layout;
  const listContainer = document.getElementById('layout-sections-list');
  if (!listContainer) return;
  listContainer.innerHTML = '';
  
  const order = layout.sectionsOrder || ["hero", "services", "about", "portfolio", "contact"];
  const padding = layout.sectionsPadding || {};
  
  const sectionNames = {
    hero: "Hero Banner",
    services: "Services Showcase",
    about: "About Toga Tex",
    portfolio: "Product Gallery",
    buyers: "Buyers & Partners",
    contact: "Get In Touch / Contact"
  };
  
  order.forEach(sectionId => {
    const name = sectionNames[sectionId] || sectionId.toUpperCase();
    const topVal = (padding[sectionId] && padding[sectionId].top) !== undefined ? padding[sectionId].top : '6';
    const bottomVal = (padding[sectionId] && padding[sectionId].bottom) !== undefined ? padding[sectionId].bottom : '6';
    
    const item = document.createElement('div');
    item.className = 'layout-section-item';
    item.setAttribute('draggable', 'true');
    item.setAttribute('data-section-id', sectionId);
    
    item.innerHTML = `
      <span class="layout-drag-handle">☰</span>
      <span class="layout-section-name">${name}</span>
      <div class="layout-spacing-controls">
        <div class="layout-spacing-control">
          <label>Top Spacing</label>
          <input type="range" class="layout-padding-slider top-padding-slider" min="0" max="12" step="0.5" value="${topVal}">
          <span class="layout-padding-val top-padding-val">${topVal}rem</span>
        </div>
        <div class="layout-spacing-control">
          <label>Bottom Spacing</label>
          <input type="range" class="layout-padding-slider bottom-padding-slider" min="0" max="12" step="0.5" value="${bottomVal}">
          <span class="layout-padding-val bottom-padding-val">${bottomVal}rem</span>
        </div>
      </div>
    `;
    
    // Range slider event listeners to update label text in real-time
    const topSlider = item.querySelector('.top-padding-slider');
    const topValLabel = item.querySelector('.top-padding-val');
    topSlider.addEventListener('input', (e) => {
      topValLabel.innerText = `${e.target.value}rem`;
    });
    
    const bottomSlider = item.querySelector('.bottom-padding-slider');
    const bottomValLabel = item.querySelector('.bottom-padding-val');
    bottomSlider.addEventListener('input', (e) => {
      bottomValLabel.innerText = `${e.target.value}rem`;
    });
    
    listContainer.appendChild(item);
  });
  
  initDragAndDrop();
}

function initDragAndDrop() {
  const listContainer = document.getElementById('layout-sections-list');
  if (!listContainer) return;
  const items = listContainer.querySelectorAll('.layout-section-item');
  let dragItem = null;
  
  items.forEach(item => {
    item.addEventListener('dragstart', (e) => {
      dragItem = item;
      setTimeout(() => item.classList.add('dragging'), 0);
    });
    
    item.addEventListener('dragend', () => {
      setTimeout(() => {
        if (dragItem) dragItem.classList.remove('dragging');
        dragItem = null;
        isDirty = true;
      }, 0);
    });
    
    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      const draggingItem = listContainer.querySelector('.dragging');
      if (!draggingItem) return;
      const siblings = [...listContainer.querySelectorAll('.layout-section-item:not(.dragging)')];
      
      const nextSibling = siblings.find(sibling => {
        const box = sibling.getBoundingClientRect();
        const offset = e.clientY - box.top - box.height / 2;
        return offset < 0;
      });
      
      if (nextSibling) {
        listContainer.insertBefore(draggingItem, nextSibling);
      } else {
        listContainer.appendChild(draggingItem);
      }
    });
  });
}

function populateBuyersTab() {
  const curLang = editingLang;
  const langBlock = cmsData.content[curLang];
  if (!langBlock) return;
  
  if (!langBlock.buyersSection) {
    langBlock.buyersSection = { title: "Our Trusted Partners", subtitle: "Working with leading global brands" };
  }
  if (!langBlock.buyers) {
    langBlock.buyers = [];
  }
  
  document.getElementById('buyers-section-title-input').value = langBlock.buyersSection.title || '';
  document.getElementById('buyers-section-subtitle-input').value = langBlock.buyersSection.subtitle || '';
  
  renderBuyersCRUDList();
}

function renderBuyersCRUDList() {
  const curLang = editingLang;
  const buyersList = cmsData.content[curLang].buyers || [];
  const wrap = document.getElementById('buyers-crud-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  
  buyersList.forEach(buyer => {
    const item = document.createElement('div');
    item.className = 'crud-item';
    item.innerHTML = `
      <div class="crud-info">
        <div class="crud-thumb" style="display:flex; align-items:center; justify-content:center; background:#1E293B; border-radius:4px; overflow:hidden; width:50px; height:50px;">
          <img src="${buyer.image}" alt="${escapeHTML(buyer.name)}" style="max-width:100%; max-height:100%; object-fit:contain;" onerror="this.onerror=null; this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%2364748B%22><path d=%22M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z%22/></svg>';">
        </div>
        <div class="crud-details">
          <h4>${escapeHTML(buyer.name)}</h4>
          <p>${escapeHTML(buyer.image)}</p>
        </div>
      </div>
      <div class="crud-actions">
        <button class="btn-edit-crud" onclick="editBuyer('${buyer.id}')">Edit</button>
        <button class="btn-delete-crud" onclick="deleteBuyer('${buyer.id}')">Delete</button>
      </div>
    `;
    wrap.appendChild(item);
  });
}

function openBuyerModal(buyer = null) {
  const modal = document.getElementById('modal-buyer');
  if (!modal) return;
  
  document.getElementById('buyer-modal-id').value = buyer ? buyer.id : '';
  document.getElementById('buyer-modal-name').value = buyer ? buyer.name : '';
  document.getElementById('buyer-modal-url').value = buyer ? buyer.image : '';
  
  document.getElementById('modal-buyer-title').innerText = buyer ? 'Edit Partner Logo' : 'Add Partner Logo';
  
  if (buyer && buyer.image) {
    document.getElementById('buyer-upload-dropzone').style.borderColor = '#334155';
    document.getElementById('buyer-modal-preview-wrap').style.display = 'flex';
    document.getElementById('buyer-modal-preview-img').src = buyer.image;
    document.getElementById('buyer-modal-preview-url').innerText = buyer.image;
  } else {
    document.getElementById('buyer-upload-dropzone').style.borderColor = '#334155';
    document.getElementById('buyer-modal-preview-wrap').style.display = 'none';
    document.getElementById('buyer-modal-preview-img').src = '';
    document.getElementById('buyer-modal-preview-url').innerText = '';
  }
  
  modal.classList.add('show');
  
  // Submit btn click binding
  document.getElementById('btn-submit-buyer-modal').onclick = () => {
    const id = document.getElementById('buyer-modal-id').value;
    const name = document.getElementById('buyer-modal-name').value;
    const image = document.getElementById('buyer-modal-url').value;
    
    if (!name) return showToast('Please enter partner name', true);
    if (!image) return showToast('Please upload or enter logo URL', true);
    
    const curLang = editingLang;
    if (!cmsData.content[curLang].buyers) {
      cmsData.content[curLang].buyers = [];
    }
    const bList = cmsData.content[curLang].buyers;
    
    if (id) {
      // Update
      const index = bList.findIndex(b => b.id === id);
      if (index > -1) {
        bList[index] = { id, name, image };
      }
    } else {
      // Add
      bList.push({
        id: 'b_' + Date.now(),
        name,
        image
      });
    }
    
    closeModal('modal-buyer');
    renderBuyersCRUDList();
    isDirty = true;
    showToast('Staged partner logo update. Remember to Save All Changes.');
  };
}

window.editBuyer = function(id) {
  const curLang = editingLang;
  const buyer = cmsData.content[curLang].buyers.find(b => b.id === id);
  if (buyer) openBuyerModal(buyer);
};

window.deleteBuyer = function(id) {
  if (!confirm('Are you sure you want to delete this partner?')) return;
  const curLang = editingLang;
  const bList = cmsData.content[curLang].buyers;
  cmsData.content[curLang].buyers = bList.filter(b => b.id !== id);
  renderBuyersCRUDList();
  isDirty = true;
  showToast('Partner logo removed from staging.');
};

// Change trackers registering helper
function setupChangeTrackers() {
  const inputs = document.querySelectorAll('.admin-content input, .admin-content select, .admin-content textarea');
  inputs.forEach(input => {
    if (input.dataset.trackerAttached) return;
    input.addEventListener('input', () => { isDirty = true; });
    input.addEventListener('change', () => { isDirty = true; });
    input.dataset.trackerAttached = 'true';
  });
}

// Render logo dynamically on both login screen and dashboard
function renderAdminLogos() {
  if (!cmsData) return;
  const curLang = cmsData.activeLanguage || 'en';
  const header = cmsData.content[curLang].header;
  
  const loginText = document.getElementById('login-logo-text');
  const loginImg = document.getElementById('login-logo-img');
  const adminText = document.getElementById('admin-logo-text');
  const adminImg = document.getElementById('admin-logo-img');
  
  if (header.logoType === 'image' && header.logoImg) {
    // Show image on login screen
    if (loginText) loginText.style.display = 'none';
    if (loginImg) {
      loginImg.src = header.logoImg;
      loginImg.alt = header.logoText || 'Logo';
      loginImg.style.display = 'block';
    }
    // Show image on admin sidebar
    if (adminText) adminText.style.display = 'none';
    if (adminImg) {
      adminImg.src = header.logoImg;
      adminImg.alt = header.logoText || 'Logo';
      adminImg.style.display = 'inline-block';
    }
  } else {
    // Show text on login screen
    if (loginImg) loginImg.style.display = 'none';
    if (loginText) {
      loginText.innerText = header.logoText || 'Toga Tex BD';
      loginText.style.display = 'block';
    }
    // Show text on admin sidebar
    if (adminImg) adminImg.style.display = 'none';
    if (adminText) {
      adminText.innerText = header.logoText || 'Toga Tex BD';
      adminText.style.display = 'inline-block';
    }
  }
  
  // Set favicon dynamically
  applyAdminFavicon();
}

// Dynamically set the admin tab favicon
function applyAdminFavicon() {
  const existingFavicons = document.querySelectorAll("link[rel~='icon']");
  existingFavicons.forEach(el => el.parentNode.removeChild(el));

  const faviconLink = document.createElement('link');
  faviconLink.rel = 'icon';
  faviconLink.type = 'image/png';
  faviconLink.href = '/images/favicon.png?v=20261207d';
  document.head.appendChild(faviconLink);
}
