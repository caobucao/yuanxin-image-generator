(() => {
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  function cleanText(value) {
    return String(value || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/`/g, '')
      .trim();
  }

  const _urlParams = new URLSearchParams(window.location.search);
  const iframeState = {
    token: cleanText(_urlParams.get('token')),
    isEmbedded: cleanText(_urlParams.get('ui_mode')) === 'embedded'
  };

  (function initDarkMode() {
    const root = document.documentElement;

    function applyTheme(isDark) {
      root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    }

    function getSystemDark() {
      try {
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      } catch (e) {
        return false;
      }
    }

    function getParentDark() {
      try {
        if (window.parent && window.parent !== window) {
          const parentDoc = window.parent.document;
          const parentTheme = parentDoc.documentElement.getAttribute('data-theme');
          if (parentTheme) return parentTheme === 'dark';
          const parentCS = window.parent.getComputedStyle(parentDoc.documentElement);
          if (parentCS.colorScheme && parentCS.colorScheme.includes('dark')) return true;
          const parentBg = parentCS.backgroundColor;
          if (parentBg) {
            const match = parentBg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (match) {
              const brightness = (parseInt(match[1]) * 299 + parseInt(match[2]) * 587 + parseInt(match[3]) * 114) / 1000;
              return brightness < 128;
            }
          }
        }
      } catch {}
      return null;
    }

    let currentDark = false;

    function syncTheme() {
      const parentDark = getParentDark();
      const isDark = parentDark !== null ? parentDark : getSystemDark();
      if (isDark !== currentDark) {
        currentDark = isDark;
        applyTheme(isDark);
      }
    }

    syncTheme();

    try {
      if (window.parent && window.parent !== window) {
        const parentDoc = window.parent.document;
        const observer = new MutationObserver(function() {
          syncTheme();
        });
        observer.observe(parentDoc.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme', 'class', 'style']
        });
      }
    } catch {}

    try {
      if (window.matchMedia) {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handler = function() {
          if (getParentDark() === null) {
            syncTheme();
          }
        };
        if (mediaQuery.addEventListener) {
          mediaQuery.addEventListener('change', handler);
        } else if (mediaQuery.addListener) {
          mediaQuery.addListener(handler);
        }
      }
    } catch {}

    window.addEventListener('focus', syncTheme);
    setInterval(syncTheme, 2000);
  })();

  const SUB2API_BASE_URL = window.location.origin;

  async function callSub2API(path) {
    if (!iframeState.token || !iframeState.isEmbedded) return null;
    const url = new URL(path, SUB2API_BASE_URL + '/').toString();
    const resp = await fetch(url, {
      headers: {
        'Authorization': 'Bearer ' + iframeState.token,
        'Accept': 'application/json'
      },
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store'
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error('API ' + resp.status + ': ' + text);
    }
    return resp.json();
  }

  function showToast(message, type = 'info') {
    let container = $('#toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('toast-visible'));
    setTimeout(() => {
      toast.classList.remove('toast-visible');
      toast.addEventListener('transitionend', () => toast.remove(), { once: true });
      setTimeout(() => toast.remove(), 400);
    }, 3000);
  }

  function showConfirm(title, message) {
    return new Promise(function(resolve) {
      var overlay = document.createElement('div');
      overlay.className = 'confirm-overlay';
      overlay.innerHTML = '<div class="confirm-backdrop"></div><div class="confirm-dialog"><div class="confirm-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/></svg></div><h3 class="confirm-title"></h3><p class="confirm-message"></p><div class="confirm-actions"><button type="button" class="confirm-btn confirm-btn-cancel">取消</button><button type="button" class="confirm-btn confirm-btn-confirm">确认清空</button></div></div>';
      overlay.querySelector('.confirm-title').textContent = title;
      overlay.querySelector('.confirm-message').textContent = message;
      document.body.appendChild(overlay);
      requestAnimationFrame(function() { overlay.classList.add('confirm-active'); });

      function close(result) {
        overlay.classList.remove('confirm-active');
        setTimeout(function() { overlay.remove(); }, 250);
        resolve(result);
      }

      overlay.querySelector('.confirm-backdrop').addEventListener('click', function() { close(false); });
      overlay.querySelector('.confirm-btn-cancel').addEventListener('click', function() { close(false); });
      overlay.querySelector('.confirm-btn-confirm').addEventListener('click', function() { close(true); });
      document.addEventListener('keydown', function handler(e) {
        if (e.key === 'Escape') {
          document.removeEventListener('keydown', handler);
          close(false);
        }
      });
    });
  }

  (() => {
    const modes = ['text', 'image', 'history'];
    const tabs = $$('.image-tabs .image-tab[data-mode]');
    const panels = $$('[data-panel]');
    if (!tabs.length || !panels.length) return;

    function setMode(mode, updateHash = false) {
      const next = modes.includes(mode) ? mode : modes[0];
      for (const tab of tabs) {
        const active = tab.dataset.mode === next;
        tab.classList.toggle('image-tab-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
      }
      for (const panel of panels) {
        const active = panel.dataset.panel === next;
        panel.hidden = !active;
        panel.setAttribute('aria-hidden', active ? 'false' : 'true');
      }
      if (updateHash) {
        history.replaceState(null, '', '#' + next);
      }
    }

    tabs.forEach(tab => {
      tab.addEventListener('click', () => setMode(tab.dataset.mode, true));
    });

    const tabList = $('.image-tabs');
    if (tabList) {
      tabList.addEventListener('keydown', e => {
        const current = tabs.findIndex(t => t.classList.contains('image-tab-active'));
        let next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          next = (current + 1) % tabs.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          next = (current - 1 + tabs.length) % tabs.length;
        } else if (e.key === 'Home') {
          e.preventDefault();
          next = 0;
        } else if (e.key === 'End') {
          e.preventDefault();
          next = tabs.length - 1;
        }
        if (next >= 0) {
          tabs[next].focus();
          setMode(tabs[next].dataset.mode, true);
        }
      });
    }

    const fromHash = location.hash.replace('#', '');
    const initial = modes.includes(fromHash) ? fromHash : (tabs.find(t => t.classList.contains('image-tab-active'))?.dataset.mode || modes[0]);
    setMode(initial, false);
  })();

  (() => {
    const panels = $$('.advanced-panel');
    if (!panels.length) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const duration = 300;

    function setExpanded(details, expanded) {
      const summary = details.querySelector('summary');
      if (summary) summary.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }

    function finishAnimation(body, callback) {
      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        body.removeEventListener('transitionend', onEnd);
        callback();
      };
      const onEnd = event => {
        if (event.target === body && event.propertyName === 'height') cleanup();
      };
      body.addEventListener('transitionend', onEnd);
      window.setTimeout(cleanup, duration + 60);
    }

    function openPanel(details, body) {
      details.open = true;
      setExpanded(details, true);
      body.style.paddingBottom = '0px';
      if (motionQuery.matches) {
        body.style.height = 'auto';
        body.style.opacity = '1';
        body.style.paddingBottom = '';
        return;
      }
      body.style.height = '0px';
      body.style.opacity = '0';
      body.style.transform = 'translateY(-6px)';
      body.dataset.animating = 'true';
      requestAnimationFrame(() => {
        body.style.paddingBottom = '';
        body.style.height = body.scrollHeight + 'px';
        body.style.opacity = '1';
        body.style.transform = 'translateY(0)';
      });
      finishAnimation(body, () => {
        body.dataset.animating = 'false';
        body.style.height = 'auto';
        body.style.paddingBottom = '';
        body.style.transform = '';
      });
    }

    function closePanel(details, body) {
      setExpanded(details, false);
      body.style.paddingBottom = window.getComputedStyle(body).paddingBottom;
      if (motionQuery.matches) {
        body.style.height = '0px';
        body.style.opacity = '0';
        details.open = false;
        body.style.paddingBottom = '';
        return;
      }
      body.style.height = body.scrollHeight + 'px';
      body.style.opacity = '1';
      body.dataset.animating = 'true';
      requestAnimationFrame(() => {
        body.style.height = '0px';
        body.style.opacity = '0';
        body.style.paddingBottom = '0px';
        body.style.transform = 'translateY(-6px)';
      });
      finishAnimation(body, () => {
        body.dataset.animating = 'false';
        details.open = false;
        body.style.paddingBottom = '';
        body.style.transform = '';
      });
    }

    panels.forEach(details => {
      const summary = details.querySelector('summary');
      const body = details.querySelector('.advanced-body');
      if (!summary || !body) return;
      details.open = false;
      body.style.height = '0px';
      body.style.opacity = '0';
      summary.setAttribute('aria-expanded', 'false');
      summary.addEventListener('click', event => {
        event.preventDefault();
        if (body.dataset.animating === 'true') return;
        if (details.open) {
          closePanel(details, body);
        } else {
          openPanel(details, body);
        }
      });
    });
  })();

  // ============================================================
  // SizeIntent 尺寸意图自动降级模块
  // ============================================================

  const SIZE_MATRIX = {
    '1:1': {
      '1k': [1920, 1920],
      '2k': [2560, 2560],
      '4k': [3840, 3840]
    },
    '4:3': {
      '1k': [1920, 1440],
      '2k': [2560, 1920],
      '4k': [3840, 2880]
    },
    '3:4': {
      '1k': [1440, 1920],
      '2k': [1920, 2560],
      '4k': [2880, 3840]
    },
    '16:9': {
      '1k': [1920, 1080],
      '2k': [2560, 1440],
      '4k': [3840, 2160]
    },
    '9:16': {
      '1k': [1080, 1920],
      '2k': [1440, 2560],
      '4k': [2160, 3840]
    }
  };

  const ASPECT_PROMPT_MAP = {
    '1:1': 'square composition',
    '4:3': 'landscape composition, 4:3 aspect ratio',
    '3:4': 'portrait composition, 3:4 aspect ratio',
    '16:9': 'cinematic wide composition, 16:9 aspect ratio',
    '9:16': 'vertical mobile composition, 9:16 aspect ratio'
  };

  const RESOLUTION_PROMPT_MAP = {
    '1k': 'high detail',
    '2k': 'ultra detailed, high resolution',
    '4k': 'extremely detailed, 4k quality, ultra high resolution'
  };

  function getGPTModelCapabilities(modelID) {
    const normalized = String(modelID || '').toLowerCase();
    
    if (normalized.startsWith('gpt-image') || normalized.startsWith('chatgpt-image')) {
      return {
        supportsSize: true,
        supportsCustomSize: true,
        supportedSizes: Object.values(SIZE_MATRIX)
          .flatMap(tiers => Object.values(tiers))
          .map(([width, height]) => `${width}x${height}`),
        maxResolution: 8192
      };
    }
    
    if (normalized.startsWith('dall-e-3')) {
      return {
        supportsSize: true,
        supportedSizes: ['1024x1024', '1792x1024', '1024x1792'],
        maxResolution: 1792
      };
    }
    
    if (normalized.startsWith('dall-e-2')) {
      return {
        supportsSize: true,
        supportedSizes: ['256x256', '512x512', '1024x1024'],
        maxResolution: 1024
      };
    }
    
    return {
      supportsSize: true,
      supportedSizes: ['1024x1024', '1536x1024', '1024x1536'],
      maxResolution: 1536
    };
  }

  function buildSizeIntent(ratio, resolutionTier) {
    const isAutoRatio = (ratio === '自动生成');
    const isAutoTier = (resolutionTier === 'auto');
    
    if (isAutoRatio && isAutoTier) {
      return {
        aspect: 'auto',
        resolution: 'auto',
        width: null,
        height: null,
        size: 'auto',
        aspectRatio: null,
        promptEnhancement: ''
      };
    }
    
    const aspectKey = isAutoRatio ? '1:1' : ratio.replace(/ 正方形| 横版| 竖版/g, '');
    const resolutionKey = isAutoTier ? '1k' : resolutionTier.toLowerCase();
    
    const sizeEntry = SIZE_MATRIX[aspectKey]?.[resolutionKey];
    const width = sizeEntry ? sizeEntry[0] : 1024;
    const height = sizeEntry ? sizeEntry[1] : 1024;
    
    const aspectDesc = ASPECT_PROMPT_MAP[aspectKey] || '';
    const resolutionDesc = RESOLUTION_PROMPT_MAP[resolutionKey] || '';
    const promptEnhancement = [aspectDesc, resolutionDesc].filter(Boolean).join(', ');
    
    return {
      aspect: aspectKey,
      resolution: resolutionKey,
      width,
      height,
      size: `${width}x${height}`,
      aspectRatio: `${width}:${height}`,
      promptEnhancement
    };
  }

  function applySizeIntentToTool(tool, sizeIntent, modelID) {
    const capabilities = getGPTModelCapabilities(modelID);
    
    
    if (sizeIntent.size === 'auto') {
      tool.size = 'auto';
      return tool;
    }
    
    if (capabilities.supportedSizes.includes(sizeIntent.size)) {
      tool.size = sizeIntent.size;
      return tool;
    }

    // The current image models accept custom sizes below the upstream limit.
    // Keep those dimensions intact instead of applying the legacy 1536px fallback.
    if (
      capabilities.supportsCustomSize &&
      sizeIntent.width > 0 &&
      sizeIntent.height > 0 &&
      Math.max(sizeIntent.width, sizeIntent.height) <= capabilities.maxResolution
    ) {
      tool.size = sizeIntent.size;
      return tool;
    }
    
    
    const scale = Math.min(
      capabilities.maxResolution / sizeIntent.width,
      capabilities.maxResolution / sizeIntent.height,
      1
    );
    const scaledWidth = Math.floor(sizeIntent.width * scale);
    const scaledHeight = Math.floor(sizeIntent.height * scale);
    
    const roundTo64 = (n) => Math.round(n / 64) * 64;
    tool.size = `${roundTo64(scaledWidth)}x${roundTo64(scaledHeight)}`;
    
    return tool;
  }

  function enhancePromptWithSizeIntent(prompt, sizeIntent) {
    if (!sizeIntent.promptEnhancement) return prompt;
    
    const lowerPrompt = prompt.toLowerCase();
    const skipKeywords = ['aspect ratio', 'resolution', 'composition', 'detail', '4k', '2k', '1k'];
    const hasExistingSizeHint = skipKeywords.some(kw => lowerPrompt.includes(kw));
    
    if (hasExistingSizeHint) return prompt;
    
    return `${prompt}, ${sizeIntent.promptEnhancement}`;
  }


  const SELECT_OPTIONS = {
      'image-api-key': [],
      'polish-api-key': [],
      'quality': [
        { value: 'auto', label: '自动' },
        { value: 'low', label: '低' },
        { value: 'medium', label: '中' },
        { value: 'high', label: '高' }
      ],
      'background': [
        { value: 'auto', label: '自动' },
        { value: 'transparent', label: '透明' },
        { value: 'opaque', label: '不透明' }
      ],
      'format': [
        { value: 'png', label: 'PNG' },
        { value: 'webp', label: 'WebP' },
        { value: 'jpeg', label: 'JPEG' }
      ]
    };
  const SELECT_VALUES = new WeakMap();

  (() => {
    let openDropdown = null;
    const panelModels = new WeakMap();
    const modelRequestVersions = new WeakMap();
    const preferredModel = 'gpt-image-2.6-sunburst';

    function positionDropdown(dropdown) {
      if (!dropdown?.menu || !dropdown.trigger?.isConnected) return;

      const rect = dropdown.trigger.getBoundingClientRect();
      const gap = 4;
      const viewportPadding = 8;
      const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPadding;
      const spaceAbove = rect.top - gap - viewportPadding;
      const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
      const availableSpace = Math.max(56, openAbove ? spaceAbove : spaceBelow);

      dropdown.menu.style.left = Math.round(rect.left) + 'px';
      dropdown.menu.style.width = Math.round(rect.width) + 'px';
      dropdown.menu.style.maxHeight = Math.floor(availableSpace) + 'px';

      const menuHeight = dropdown.menu.getBoundingClientRect().height;
      const top = openAbove
        ? rect.top - gap - menuHeight
        : rect.bottom + gap;
      dropdown.menu.style.top = Math.max(viewportPadding, Math.min(
        window.innerHeight - viewportPadding - menuHeight,
        top
      )) + 'px';
    }

    function closeDropdown() {
      if (openDropdown) {
        openDropdown.wrapper.classList.remove('select-open');
        openDropdown.trigger.setAttribute('aria-expanded', 'false');
        openDropdown.menu.remove();
        window.removeEventListener('resize', openDropdown.reposition);
        window.removeEventListener('scroll', openDropdown.reposition, true);
        openDropdown = null;
      }
    }

    document.addEventListener('click', e => {
      if (openDropdown && !openDropdown.wrapper.contains(e.target) && !openDropdown.menu.contains(e.target)) {
        closeDropdown();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeDropdown();
    });

    function getFieldOptions(field, optionsKey) {
      if (optionsKey === 'image-model' || optionsKey === 'polish-model') {
        const models = panelModels.get(field.closest('.mode-panel')) || {};
        return models[optionsKey === 'polish-model' ? 'polish' : 'image'] || [];
      }
      return SELECT_OPTIONS[optionsKey] || [];
    }

    function setSelectValue(trigger, option) {
      SELECT_VALUES.set(trigger, option?.value || '');
      const value = trigger.querySelector('.select-value');
      if (value) value.textContent = option?.label || '';
    }

    function createSelect(field, optionsKey, onChange) {
      const trigger = field.querySelector('.select-trigger');
      if (!trigger) return;
      const wrapper = trigger.closest('.relative') || trigger.parentElement;
      const initialOptions = getFieldOptions(field, optionsKey);
      const initialLabel = trigger.querySelector('.select-value')?.textContent?.trim();
      const initialOption = initialOptions.find(opt => opt.value === SELECT_VALUES.get(trigger))
        || initialOptions.find(opt => opt.label === initialLabel)
        || initialOptions[0];
      if (initialOption) setSelectValue(trigger, initialOption);
      trigger.disabled = initialOptions.length === 0;

      trigger.addEventListener('click', e => {
        e.stopPropagation();
        const options = getFieldOptions(field, optionsKey);
        if (trigger.disabled || options.length === 0) return;
        if (openDropdown?.wrapper === wrapper) {
          closeDropdown();
          return;
        }
        closeDropdown();

        const menu = document.createElement('div');
        menu.className = 'select-menu';
        options.forEach(opt => {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'select-option' + (opt.value === SELECT_VALUES.get(trigger) ? ' select-option-active' : '');
          item.textContent = opt.label;
          item.addEventListener('click', ev => {
            ev.stopPropagation();
            setSelectValue(trigger, opt);
            closeDropdown();
            updateCost();
            if (onChange) onChange(opt.value);
          });
          menu.appendChild(item);
        });

        const dropdown = {
          wrapper,
          trigger,
          menu,
          reposition: null
        };
        dropdown.reposition = () => positionDropdown(dropdown);
        wrapper.classList.add('select-open');
        trigger.setAttribute('aria-expanded', 'true');
        document.body.appendChild(menu);
        openDropdown = dropdown;
        window.addEventListener('resize', dropdown.reposition);
        window.addEventListener('scroll', dropdown.reposition, true);
        positionDropdown(dropdown);

        const firstItem = menu.querySelector('.select-option');
        if (firstItem) firstItem.focus();
      });

      trigger.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger.click();
        }
      });
    }

    function initPanelSelects(panel) {
      if (!panel) return;
      const fields = $$('.image-field', panel);
      fields.forEach(field => {
        const trigger = field.querySelector('.select-trigger');
        if (!trigger) return;
        const label = field.querySelector('.input-label');
        if (!label) return;
        const labelText = label.textContent.trim();
        let key = field.dataset.selectKey || '';
        if (!key && (labelText.includes('API') || labelText.includes('密钥'))) key = 'image-api-key';
        else if (!key && labelText.includes('模型')) key = 'image-model';
        else if (!key && labelText.includes('质量')) key = 'quality';
        else if (!key && labelText.includes('背景')) key = 'background';
        else if (!key && labelText.includes('输出格式')) key = 'format';
        if (key) {
          const modelType = key.startsWith('polish-') ? 'polish' : 'image';
          const onChange = key === 'image-api-key' || key === 'polish-api-key'
            ? () => loadModelsForPanel(panel, modelType)
            : null;
          createSelect(field, key, onChange);
        }
      });
    }

    function getPanelField(panel, selectKey) {
      return panel.querySelector(`[data-select-key="${selectKey}"]`);
    }

    function setModelStatus(panel, modelType, message, options = []) {
      const field = getPanelField(panel, modelType + '-model');
      const trigger = field?.querySelector('.select-trigger');
      if (!trigger) return;

      const models = panelModels.get(panel) || {};
      models[modelType] = options;
      panelModels.set(panel, models);
      trigger.disabled = options.length === 0;
      if (options.length === 0) {
        SELECT_VALUES.set(trigger, '');
        const value = trigger.querySelector('.select-value');
        if (value) value.textContent = message;
        return;
      }

      const selected = modelType === 'image'
        ? options.find(option => option.value === preferredModel) || options[0]
        : options[0];
      setSelectValue(trigger, selected);
    }

    async function loadModelsForPanel(panel, modelType = 'image') {
      const versions = modelRequestVersions.get(panel) || {};
      const version = (versions[modelType] || 0) + 1;
      versions[modelType] = version;
      modelRequestVersions.set(panel, versions);
      const apiKey = getSelectedApiKey(panel, modelType);
      if (!apiKey) {
        setModelStatus(panel, modelType, '请选择 API 密钥');
        return;
      }

      setModelStatus(panel, modelType, '正在加载模型…');
      try {
        const response = await fetch(new URL('/v1/models', SUB2API_BASE_URL).toString(), {
          headers: {
            'Authorization': 'Bearer ' + apiKey,
            'Accept': 'application/json'
          },
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store'
        });
        if (!response.ok) throw new Error('模型列表请求失败');
        const payload = await response.json();
        const items = Array.isArray(payload?.data) ? payload.data : [];
        const models = items
          .map(item => typeof item?.id === 'string' ? item.id.trim() : '')
          .filter(Boolean)
          .map(id => ({ value: id, label: id }));

        if (modelRequestVersions.get(panel)?.[modelType] !== version) return;
        if (models.length === 0) {
          setModelStatus(panel, modelType, '该 API Key 暂无可用模型');
          return;
        }
        setModelStatus(panel, modelType, '', models);
      } catch (error) {
        if (modelRequestVersions.get(panel)?.[modelType] !== version) return;
        setModelStatus(panel, modelType, '模型加载失败，请刷新重试');
      }
    }

    function getResponseItems(payload) {
      const data = payload?.data;
      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.items)) return data.items;
      return [];
    }

    async function fetchKeysForGroup(groupId) {
      const pageSize = 100;
      const items = [];
      let page = 1;

      while (true) {
        const query = new URLSearchParams({
          group_id: String(groupId),
          page: String(page),
          page_size: String(pageSize)
        });
        const payload = await callSub2API('/api/v1/keys?' + query.toString());
        const pageItems = getResponseItems(payload);
        items.push(...pageItems);

        const pages = Number(payload?.data?.pages);
        if (Number.isFinite(pages) && pages > 0 ? page >= pages : pageItems.length < pageSize) {
          break;
        }
        if (pageItems.length === 0) break;
        page += 1;
      }

      return items;
    }

    function setApiKeyStatus(panel, modelType, message, options = []) {
      const field = getPanelField(panel, modelType + '-api-key');
      const trigger = field?.querySelector('.select-trigger');
      if (!trigger) return;
      trigger.disabled = options.length === 0;
      if (options.length === 0) {
        SELECT_VALUES.set(trigger, '');
        const value = trigger.querySelector('.select-value');
        if (value) value.textContent = message;
        return;
      }
      setSelectValue(trigger, options[0]);
    }

    async function fetchKeyOptionsForGroups(groups) {
      if (groups.length === 0) return { options: [], failed: false, allFailed: false };
      const results = await Promise.allSettled(groups.map(group => fetchKeysForGroup(group.id)));
      const successful = results.filter(result => result.status === 'fulfilled');
      const items = successful.flatMap(result => result.value);
      const uniqueKeys = new Map();
      items.forEach(item => {
        const value = cleanText(item?.key);
        if (!value || (item?.status && item.status !== 'active') || uniqueKeys.has(value)) return;
        uniqueKeys.set(value, {
          value,
          label: cleanText(item.name || item.key || '未命名密钥')
        });
      });
      return {
        options: Array.from(uniqueKeys.values()),
        failed: results.some(result => result.status === 'rejected'),
        allFailed: successful.length === 0
      };
    }

    async function fetchAndPopulateApiKeys() {
      const panels = [$('#panel-text'), $('#panel-image')].filter(Boolean);
      panels.forEach(panel => {
        setModelStatus(panel, 'image', '请在元欣 AI 菜单中打开');
        setModelStatus(panel, 'polish', '请在元欣 AI 菜单中打开');
      });
      if (!iframeState.isEmbedded || !iframeState.token) return;

      try {
        const groupsResponse = await callSub2API('/api/v1/groups/available');
        const groups = getResponseItems(groupsResponse)
          .filter(group => Number.isFinite(Number(group?.id)))
          .filter((group, index, groups) => groups.findIndex(item => String(item.id) === String(group.id)) === index);
        const groupSets = {
          image: groups.filter(group => group?.allow_image_generation === true),
          polish: groups.filter(group => group?.allow_image_generation !== true)
        };
        const results = await Promise.all(['image', 'polish'].map(async modelType => ({
          modelType,
          ...await fetchKeyOptionsForGroups(groupSets[modelType])
        })));

        results.forEach(({ modelType, options, failed, allFailed }) => {
          SELECT_OPTIONS[modelType + '-api-key'] = options;
          const noGroupsMessage = modelType === 'image'
            ? '未找到支持图片生成的分组'
            : '未找到非生图分组';
          const errorMessage = modelType === 'image'
            ? '生图分组密钥加载失败，请刷新重试'
            : '润色分组密钥加载失败，请刷新重试';
          const emptyMessage = modelType === 'image'
            ? '未找到可用生图密钥'
            : '未找到可用润色密钥';
          const message = allFailed ? errorMessage
            : options.length ? ''
              : groupSets[modelType].length ? emptyMessage : noGroupsMessage;
          panels.forEach(panel => setApiKeyStatus(panel, modelType, message, options));
          if (failed) {
            showToast(modelType === 'image' ? '部分生图分组密钥加载失败' : '部分润色分组密钥加载失败', 'error');
          }
        });
      } catch (e) {
        panels.forEach(panel => {
          setApiKeyStatus(panel, 'image', 'API 密钥加载失败，请刷新重试');
          setApiKeyStatus(panel, 'polish', 'API 密钥加载失败，请刷新重试');
        });
      }
    }

    (async () => {
      await fetchAndPopulateApiKeys();
      initPanelSelects($('#panel-text'));
      initPanelSelects($('#panel-image'));
      [$('#panel-text'), $('#panel-image')].filter(Boolean).forEach(panel => {
        if (getSelectedApiKey(panel, 'image')) loadModelsForPanel(panel, 'image');
        if (getSelectedApiKey(panel, 'polish')) loadModelsForPanel(panel, 'polish');
      });
    })();
  })();

  (() => {
    $$('.field-ratio').forEach(field => {
      const cards = $$('.ratio-card', field);
      const tierBtns = $$('.tier-btn', field);
      const display = $('.image-active-value', field);

      cards.forEach(card => {
        card.addEventListener('click', () => {
          cards.forEach(c => c.classList.remove('ratio-card-active'));
          card.classList.add('ratio-card-active');
          const ratio = card.querySelector('.ratio-label')?.textContent || '';
          if (display) display.textContent = ratio;
          updateCost();
        });
      });

      tierBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          tierBtns.forEach(b => b.classList.remove('tier-btn-active'));
          btn.classList.add('tier-btn-active');
          updateCost();
        });
      });
    });
  })();

  (() => {
    $$('.image-range').forEach(range => {
      const field = range.closest('.field-prompt');
      if (!field) return;
      const display = $('.image-active-value', field);
      if (display) {
        const update = () => {
          display.textContent = range.value;
          updateCost();
        };
        range.addEventListener('input', update);
        update();
      }
    });

    $$('textarea.input, textarea.prompt-textarea').forEach(textarea => {
      const field = textarea.closest('.image-field');
      if (!field) return;
      const counter = $('.char-count', field);
      if (counter) {
        const update = () => {
          counter.textContent = textarea.value.length + ' 字符';
        };
        textarea.addEventListener('input', update);
        update();
      }
    });
  })();

  (() => {
    $$('.prompt-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const field = chip.closest('.image-field');
        if (!field) return;
        const textarea = $('textarea.input, textarea.prompt-textarea', field);
        if (textarea) {
          textarea.value = chip.textContent;
          textarea.dispatchEvent(new Event('input'));
          textarea.focus();
        }
      });
    });
  })();

  (() => {
    const panel = $('#panel-image');
    if (!panel) return;
    const fileInput = $('input[type="file"]', panel);
    const uploadLabel = $('.reference-upload', panel);
    const listContainer = $('.mock-reference-list', panel);
    const countDisplay = $('.image-muted', panel);
    if (!fileInput || !listContainer) return;

    let files = [];

    function updateCount() {
      if (countDisplay) countDisplay.textContent = files.length + ' / 4';
      if (uploadLabel) uploadLabel.style.display = files.length >= 4 ? 'none' : '';
    }

    function renderList() {
      listContainer.innerHTML = '';
      files.forEach((f, i) => {
        const item = document.createElement('div');
        item.className = 'reference-item';

        if (f.dataUrl) {
          const img = document.createElement('img');
          img.src = f.dataUrl;
          img.alt = f.name;
          img.className = 'reference-thumb';
          item.appendChild(img);
        }

        const nameSpan = document.createElement('span');
        nameSpan.className = 'reference-name';
        nameSpan.textContent = f.name;
        nameSpan.title = f.name;
        item.appendChild(nameSpan);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'reference-remove';
        removeBtn.innerHTML = '&times;';
        removeBtn.title = '移除';
        removeBtn.addEventListener('click', () => {
          files.splice(i, 1);
          renderList();
          updateCount();
        });
        item.appendChild(removeBtn);

        listContainer.appendChild(item);
      });
      updateCost();
    }

    fileInput.addEventListener('change', () => {
      const newFiles = Array.from(fileInput.files);
      const remaining = 4 - files.length;
      if (remaining <= 0) {
        showToast('最多上传 4 张参考图', 'warning');
        fileInput.value = '';
        return;
      }
      const toAdd = newFiles.slice(0, remaining);
      if (newFiles.length > remaining) {
        showToast('已达上限，仅添加前 ' + remaining + ' 张', 'warning');
      }
      let loaded = 0;
      toAdd.forEach(file => {
        if (file.size > 20 * 1024 * 1024) {
          showToast(file.name + ' 超过 20MB 限制', 'error');
          loaded++;
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          files.push({ name: file.name, dataUrl: reader.result });
          loaded++;
          if (loaded === toAdd.length) renderList();
        };
        reader.onerror = () => {
          loaded++;
          showToast(file.name + ' 读取失败', 'error');
          if (loaded === toAdd.length) renderList();
        };
        reader.readAsDataURL(file);
      });
      fileInput.value = '';
    });

    if (uploadLabel) {
      uploadLabel.addEventListener('dragover', e => {
        e.preventDefault();
        uploadLabel.classList.add('reference-upload-hover');
      });
      uploadLabel.addEventListener('dragleave', () => {
        uploadLabel.classList.remove('reference-upload-hover');
      });
      uploadLabel.addEventListener('drop', e => {
        e.preventDefault();
        uploadLabel.classList.remove('reference-upload-hover');
        const dt = e.dataTransfer;
        if (dt.files.length) {
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event('change'));
        }
      });
    }

    panel._getFiles = () => files;
    updateCount();
  })();

  function updateCost() {
    const PRICE_PER_IMAGE = 0.06;

    $$('.mode-panel').forEach(panel => {
      const costEl = $('.cost-value', panel);
      if (!costEl) return;

      let count = 1;

      const range = $('.image-range', panel);
      if (range) count = parseInt(range.value) || 1;

      const total = (PRICE_PER_IMAGE * count).toFixed(2);
      costEl.textContent = '$' + total;
    });
  }

  updateCost();

  // 最大重试次数：请求失败时最多重试3次
  const MAX_ATTEMPTS = 3;
  // 重试等待间隔：两次重试之间暂停15秒（单位：毫秒）
  const RETRY_BACKOFF_MS = 15000;
  // 最大并发数：同时生成的图片数量上限，避免并发过高导致接口限流
  const MAX_CONCURRENT = 10;

  function isRetryableError(err) {
    const msg = (err.message || '').toLowerCase();
    if (msg.includes('service temporarily unavailable')) return true;
    if (msg.includes('524') || msg.includes('504') || msg.includes('gateway time-out')) return true;
    if (msg.includes('origin_gateway_timeout')) return true;
    if (msg.includes('api_error') || msg.includes('server_error')) return true;
    if (/http 50[234]/.test(msg) || /http 524/.test(msg)) return true;
    return false;
  }

  function getErrorHint(err) {
    const msg = (err.message || '').toLowerCase();
    if (msg.includes('moderation_blocked') || msg.includes('content_policy_violation'))
      return '内容审核拦截，提示词可能包含违规内容';
    if (msg.includes('rate_limit_exceeded'))
      return '限速，请稍后再试';
    if (msg.includes('insufficient_quota') || msg.includes('billing_hard_limit_reached'))
      return '账户额度不足，请更换 API 密钥';
    if (msg.includes('model_not_found'))
      return 'ApiKey找不到指定模型，请检查模型配置';
    if (msg.includes('service temporarily unavailable'))
      return '服务暂时不可用，已自动重试';
    if (msg.includes('524') || msg.includes('504') || msg.includes('gateway time-out'))
      return '上游网关超时，生成可能仍在进行';
    return '';
  }

  async function requestImagesAPI(baseURL, apiKey, requestBody, onProgress) {
    const fullURL = baseURL + '/v1/images/generations';
    if (onProgress) onProgress('正在生成图片，请稍等...');
    const response = await fetch(fullURL, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    if (!response.ok) {
      const errText = await response.text();
      let msg = 'HTTP ' + response.status;
      try { msg = JSON.parse(errText).error?.message || msg; } catch {}
      const err = new Error(msg);
      err.httpStatus = response.status;
      throw err;
    }
    const data = await response.json();
    const first = data.data?.[0];
    if (!first?.b64_json) {
      throw new Error('Images API 未返回可用图片数据');
    }
    return { imageB64: first.b64_json, revisedPrompt: first.revised_prompt || '' };
  }

  async function requestImagesEditAPI(baseURL, apiKey, formData, onProgress) {
    const fullURL = baseURL + '/v1/images/edits';
    if (onProgress) onProgress('正在生成图片，请稍等...');
    const response = await fetch(fullURL, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + apiKey },
      body: formData
    });
    if (!response.ok) {
      const errText = await response.text();
      let msg = 'HTTP ' + response.status;
      try { msg = JSON.parse(errText).error?.message || msg; } catch {}
      const err = new Error(msg);
      err.httpStatus = response.status;
      throw err;
    }
    const data = await response.json();
    const first = data.data?.[0];
    if (!first?.b64_json) {
      throw new Error('Images Edit API 未返回可用图片数据');
    }
    return { imageB64: first.b64_json, revisedPrompt: first.revised_prompt || '' };
  }

  async function requestTextAPI(baseURL, apiKey, model, prompt) {
    const response = await fetch(baseURL + '/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!response.ok) {
      const errText = await response.text();
      let msg = 'HTTP ' + response.status;
      try { msg = JSON.parse(errText).error?.message || msg; } catch {}
      const err = new Error(msg);
      err.httpStatus = response.status;
      throw err;
    }
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text;
    const text = Array.isArray(content)
      ? content.map(part => typeof part === 'string' ? part : part?.text || '').join('')
      : String(content || '');
    if (!text.trim()) throw new Error('润色接口未返回有效内容');
    return text.trim();
  }

  async function generateWithConcurrency(tasks, maxConcurrent, onProgress) {
    const results = new Array(tasks.length);
    let completedCount = 0;
    let nextIndex = 0;

    function updateProgress() {
      if (onProgress) {
        onProgress('已完成 ' + completedCount + '/' + tasks.length + ' 张图片');
      }
    }

    async function runTask(index) {
      const task = tasks[index];
      try {
        results[index] = await task();
        completedCount++;
        updateProgress();
      } catch (err) {
        results[index] = { error: err, index };
        completedCount++;
        updateProgress();
      }
    }

    const workers = [];
    const concurrentCount = Math.min(maxConcurrent, tasks.length);

    for (let i = 0; i < concurrentCount; i++) {
      workers.push((async () => {
        while (nextIndex < tasks.length) {
          const currentIndex = nextIndex++;
          await runTask(currentIndex);
        }
      })());
    }

    await Promise.all(workers);
    return results;
  }

  function getSelectedApiKey(panel, modelType = 'image') {
    const field = panel.querySelector(`[data-select-key="${modelType}-api-key"]`);
    const trigger = field?.querySelector('.select-trigger');
    if (!trigger) return null;
    const options = SELECT_OPTIONS[modelType + '-api-key'] || [];
    const match = options.find(o => o.value === SELECT_VALUES.get(trigger));
    return match ? match.value : null;
  }

  function getSelectedModel(panel, modelType = 'image') {
    const field = panel.querySelector(`[data-select-key="${modelType}-model"]`);
    const trigger = field?.querySelector('.select-trigger');
    return trigger ? SELECT_VALUES.get(trigger) || '' : '';
  }

  function getPanelParams(panel) {
    const textarea = panel.querySelector('textarea.input, textarea.prompt-textarea');
    const prompt = textarea ? textarea.value.trim() : '';
    const modelSelect = panel.querySelectorAll('.select-trigger');
    const model = getSelectedModel(panel, 'image');
    const polishModel = getSelectedModel(panel, 'polish');
    let quality = 'auto';
    let outputFormat = 'png';
    modelSelect.forEach(trigger => {
      const f = trigger.closest('.image-field');
      if (!f) return;
      const lbl = f.querySelector('.input-label');
      if (!lbl) return;
      const txt = lbl.textContent.trim();
      const val = trigger.querySelector('.select-value')?.textContent?.trim() || '';
      if (txt.includes('质量')) quality = SELECT_OPTIONS['quality']?.find(o => o.label === val)?.value || quality;
      if (txt.includes('输出格式')) outputFormat = SELECT_OPTIONS['format']?.find(o => o.label === val)?.value || outputFormat;
    });
    const activeCard = panel.querySelector('.ratio-card-active');
    const ratio = activeCard?.querySelector('.ratio-label')?.textContent || '自动生成';
    
    const tierBtn = panel.querySelector('.tier-btn-active');
    const resolutionTier = tierBtn?.dataset?.tier || 'auto';
    
    
    const sizeIntent = buildSizeIntent(ratio, resolutionTier);
    
    const range = panel.querySelector('.image-range');
    const count = range ? parseInt(range.value) || 1 : 1;
    return { prompt, model, polishModel, quality, outputFormat, sizeIntent, ratio, resolutionTier, count };
  }

  async function textToImage({ prompt, baseURL, apiKey, imageModel, sizeIntent, quality, outputFormat, onProgress }) {
    const sizeConfig = applySizeIntentToTool({ size: 'auto' }, sizeIntent, imageModel);
    const enhancedPrompt = enhancePromptWithSizeIntent(prompt, sizeIntent);
    const imagesBody = {
      model: imageModel,
      prompt: enhancedPrompt,
      n: 1,
      size: sizeConfig.size === 'auto' ? '1024x1024' : sizeConfig.size,
      quality: quality || 'auto',
      output_format: outputFormat || 'png',
      response_format: 'b64_json'
    };
    return requestImagesAPI(baseURL, apiKey, imagesBody, onProgress);
  }

  async function imageToImage({ prompt, sourceImages, baseURL, apiKey, imageModel, sizeIntent, quality, outputFormat, onProgress }) {
    const sizeConfig = applySizeIntentToTool({ size: 'auto' }, sizeIntent, imageModel);
    const enhancedPrompt = enhancePromptWithSizeIntent(prompt, sizeIntent);
    const form = new FormData();
    for (let i = 0; i < sourceImages.length; i++) {
      const dataURL = sourceImages[i];
      const base64Part = dataURL.slice(dataURL.indexOf(',') + 1);
      const mimeType = dataURL.slice(5, dataURL.indexOf(';')) || 'image/png';
      const ext = mimeType.split('/')[1] || 'png';
      const binary = atob(base64Part);
      const bytes = new Uint8Array(binary.length);
      for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
      const blob = new Blob([bytes], { type: mimeType });
      form.append(i === 0 ? 'image' : 'image[]', blob, 'source-' + (i + 1) + '.' + ext);
    }
    form.append('prompt', enhancedPrompt);
    form.append('model', imageModel);
    form.append('n', '1');
    form.append('size', sizeConfig.size === 'auto' ? '1024x1024' : sizeConfig.size);
    form.append('quality', quality || 'auto');
    form.append('output_format', outputFormat || 'png');
    form.append('response_format', 'b64_json');
    return requestImagesEditAPI(baseURL, apiKey, form, onProgress);
  }

  (() => {
    $$('.prompt-polish-button').forEach(button => {
      button.addEventListener('click', async () => {
        const panel = button.closest('.mode-panel');
        const textarea = panel?.querySelector('textarea.input, textarea.prompt-textarea');
        if (!panel || !textarea) return;
        const prompt = textarea.value.trim();
        if (!prompt) {
          showToast('请先输入提示词', 'warning');
          textarea.focus();
          return;
        }

        const apiKey = getSelectedApiKey(panel, 'polish');
        const model = getSelectedModel(panel, 'polish');
        if (!apiKey) {
          showToast('请选择润色模型 API 密钥', 'warning');
          return;
        }
        if (!model) {
          showToast('请选择润色模型', 'warning');
          return;
        }

        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = '润色中…';
        try {
          const polished = await requestTextAPI(
            SUB2API_BASE_URL,
            apiKey,
            model,
            '为这段生图提示词润色，只给润色结果，不要多余的可选项，纯文字：\n' + prompt
          );
          textarea.value = polished;
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
          showToast('提示词润色完成', 'success');
        } catch (error) {
          showToast('提示词润色失败：' + (error.message || '请稍后重试'), 'error');
        } finally {
          button.disabled = false;
          button.textContent = originalText;
        }
      });
    });
  })();

  (() => {
    function getFormatMime(fmt) {
      return fmt === 'jpeg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
    }

    $$('.image-submit').forEach(btn => {
      btn.addEventListener('click', async () => {
        const panel = btn.closest('.mode-panel');
        if (!panel) return;

        const { prompt, model, quality, outputFormat, sizeIntent, ratio, resolutionTier, count } = getPanelParams(panel);
        if (!prompt) {
          showToast('请输入提示词', 'warning');
          const ta = panel.querySelector('textarea.input, textarea.prompt-textarea');
          if (ta) ta.focus();
          return;
        }

        if (!model) {
          showToast('请等待模型列表加载完成，或重新选择 API 密钥', 'warning');
          return;
        }

        const apiKey = getSelectedApiKey(panel, 'image');
        if (!apiKey) {
          showToast('请选择 API 密钥', 'warning');
          return;
        }

        const mode = panel.dataset.panel;
        let sourceImages = [];
        if (mode === 'image') {
          const files = panel._getFiles ? panel._getFiles() : [];
          if (files.length === 0) {
            showToast('请先上传参考图', 'warning');
            return;
          }
          sourceImages = files.map(f => f.dataUrl);
        }

        const canvas = panel.querySelector('.image-canvas');
        if (!canvas) return;

        btn.disabled = true;
        btn.dataset.originalHTML = btn.innerHTML;
        btn.innerHTML = '<svg class="h-5 w-5 gen-btn-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182"/></svg> 生成中...';

        const startTime = Date.now();
        let timerInterval = null;

        canvas.innerHTML = '<div class="gen-loading"><div class="gen-spinner"></div><p class="gen-loading-text">正在并行生成 ' + count + ' 张图片，请稍候...</p><p class="gen-loading-hint gen-timer">已用时 0.0 秒</p><p class="gen-progress-text">准备中...</p></div>';

        const timerEl = canvas.querySelector('.gen-timer');
        const progressEl = canvas.querySelector('.gen-progress-text');

        timerInterval = setInterval(() => {
          if (timerEl) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            timerEl.textContent = '已用时 ' + elapsed + ' 秒';
          }
        }, 100);

        function onProgress(desc) {
          if (progressEl) progressEl.textContent = desc;
        }

        const baseURL = window.location.origin;

        try {
          const tasks = [];
          for (let i = 0; i < count; i++) {
            tasks.push(async () => {
              if (mode === 'image') {
                return imageToImage({ prompt, sourceImages, baseURL, apiKey, imageModel: model, sizeIntent, quality, outputFormat, onProgress: (desc) => onProgress('图片 ' + (i + 1) + '/' + count + ': ' + desc) });
              } else {
                return textToImage({ prompt, baseURL, apiKey, imageModel: model, sizeIntent, quality, outputFormat, onProgress: (desc) => onProgress('图片 ' + (i + 1) + '/' + count + ': ' + desc) });
              }
            });
          }

          const results = await generateWithConcurrency(tasks, MAX_CONCURRENT, onProgress);

          if (timerInterval) clearInterval(timerInterval);
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

          const successfulResults = [];
          const failedIndices = [];
          results.forEach((result, index) => {
            if (result && result.imageB64) {
              successfulResults.push({ ...result, index });
            } else {
              failedIndices.push(index);
            }
          });

          if (successfulResults.length === 0) {
            throw new Error('所有图片生成均失败，请稍后重试');
          }

          const mimeType = getFormatMime(outputFormat);
          const now = new Date();
          const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
          const headTitle = mode === 'image' ? '参考图改绘结果' : '本次生成结果';
          const failNote = failedIndices.length > 0 ? '（' + failedIndices.length + ' 张生成失败）' : '';
          const headDesc = mode === 'image'
            ? '基于参考图生成 ' + successfulResults.length + '/' + count + ' 张，耗时 ' + elapsed + ' 秒' + failNote
            : '并行生成 ' + successfulResults.length + '/' + count + ' 张，耗时 ' + elapsed + ' 秒' + failNote;

          let imagesHTML = '';
          successfulResults.forEach((result, idx) => {
            const dataURL = 'data:' + mimeType + ';base64,' + result.imageB64;
            const badge = String(idx + 1).padStart(2, '0');
            imagesHTML += '<div class="result-image-wrap" data-index="' + idx + '"><img src="' + dataURL + '" alt="生成图片 ' + badge + '" loading="lazy" class="result-image" data-action="preview"><span class="result-badge">' + badge + '</span><div class="result-actions"><button type="button" class="result-action-btn" data-action="download" data-index="' + idx + '" title="下载"><svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/></svg></button><button type="button" class="result-action-btn" data-action="preview" data-index="' + idx + '" title="放大预览"><svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6"/></svg></button></div></div>';
          });

          const previewClass = successfulResults.length === 1 ? 'gen-single-preview' : 'gen-multi-preview';
          canvas.innerHTML = '<div class="gen-results"><div class="gen-result-head"><div><h3>' + headTitle + '</h3><p>' + headDesc + '</p></div><span class="gen-status">完成 · ' + timeStr + '</span></div><div class="' + previewClass + '">' + imagesHTML + '</div></div>';

          const previewImages = canvas.querySelectorAll('.result-image[data-action="preview"], .result-action-btn[data-action="preview"]');
          previewImages.forEach(el => {
            el.addEventListener('click', (e) => {
              e.stopPropagation();
              const wrap = el.closest('.result-image-wrap');
              const idx = parseInt(wrap?.dataset?.index ?? el.dataset?.index ?? '0');
              const result = successfulResults[idx];
              if (result) {
                const dataURL = 'data:' + mimeType + ';base64,' + result.imageB64;
                showImageLightbox(dataURL);
              }
            });
          });

          canvas.querySelectorAll('.result-action-btn[data-action="download"]').forEach(downloadBtn => {
            downloadBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              const idx = parseInt(downloadBtn.dataset.index);
              const result = successfulResults[idx];
              if (result) {
                const dataURL = 'data:' + mimeType + ';base64,' + result.imageB64;
                const a = document.createElement('a');
                a.href = dataURL;
                a.download = 'generated-image-' + Date.now() + '-' + (idx + 1) + '.' + outputFormat;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                showToast('开始下载图片 ' + (idx + 1), 'success');
              }
            });
          });

          const baseTimestamp = Date.now();
          for (const [idx, result] of successfulResults.entries()) {
            await saveToHistory({
              id: baseTimestamp + idx,
              mode: mode === 'image' ? '图生图' : '文生图',
              prompt: prompt.substring(0, 60),
              count: 1,
              ratio: ratio,
              format: outputFormat.toUpperCase(),
              cost: panel.querySelector('.cost-value')?.textContent || '$0.00',
              timestamp: now.toISOString(),
              thumbnail: 'data:' + mimeType + ';base64,' + result.imageB64
            });
          }

        } catch (err) {
          if (timerInterval) clearInterval(timerInterval);
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
          const hint = getErrorHint(err);
          const hintHtml = hint ? '<p class="gen-loading-hint" style="color:#f59e0b">' + hint + '</p>' : '';
          canvas.innerHTML = '<div class="gen-loading"><div class="image-empty-icon" style="background:linear-gradient(135deg,#fecaca,#fef2f2);color:#ef4444"><svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/></svg></div><h3>生成失败</h3><p>' + (err.message || '未知错误') + '</p>' + hintHtml + '<p class="gen-loading-hint">耗时 ' + elapsed + ' 秒</p></div>';
          showToast('生成失败: ' + (err.message || '未知错误'), 'error');
        } finally {
          btn.disabled = false;
          btn.innerHTML = btn.dataset.originalHTML || '<svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"/></svg> 生成图片';
        }
      });
    });

    $$('.image-canvas').forEach(canvas => {
      if (!canvas.querySelector('.gen-results') && !canvas.querySelector('.mock-results')) {
        canvas.innerHTML = '<div class="image-empty"><div class="image-empty-icon"><svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"/></svg></div><h3>等待生成</h3><p>输入提示词并点击「生成图片」按钮开始创作。</p></div>';
      }
    });
  })();

  function showImageLightbox(imageSrc) {
    let overlay = document.getElementById('image-lightbox');
    if (overlay) {
      overlay.remove();
    }

    overlay = document.createElement('div');
    overlay.id = 'image-lightbox';
    overlay.className = 'lightbox-overlay';
    overlay.innerHTML = '<div class="lightbox-backdrop"></div><div class="lightbox-container"><img src="' + imageSrc + '" alt="图片预览" class="lightbox-image"><button type="button" class="lightbox-close" title="关闭">&times;</button><button type="button" class="lightbox-download" title="下载"><svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/></svg></button></div>';

    document.body.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.classList.add('lightbox-active');
    });

    const closeLightbox = () => {
      overlay.classList.remove('lightbox-active');
      setTimeout(() => {
        overlay.remove();
      }, 300);
    };

    overlay.querySelector('.lightbox-backdrop').addEventListener('click', closeLightbox);
    overlay.querySelector('.lightbox-close').addEventListener('click', closeLightbox);

    overlay.querySelector('.lightbox-download').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = imageSrc;
      a.download = 'image-' + Date.now() + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('开始下载图片', 'success');
    });

    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        closeLightbox();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);
  }

  const HISTORY_KEY = 'image_gen_history';
  const HISTORY_DB_NAME = 'yuanxin_image_generator_history';
  const HISTORY_DB_VERSION = 1;
  const HISTORY_STORE_NAME = 'history';
  let historyDbPromise = null;

  function sortHistory(history) {
    return history.sort((a, b) => {
      const aId = Number(a?.id) || 0;
      const bId = Number(b?.id) || 0;
      return bId - aId;
    });
  }

  function readLegacyHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const history = raw ? JSON.parse(raw) : [];
      return Array.isArray(history) ? sortHistory(history) : [];
    } catch (e) {
      return [];
    }
  }

  function saveLegacyHistory(history) {
    const pending = [...history];

    while (pending.length > 0) {
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(pending));
        return true;
      } catch (e) {
        if (e.name === 'QuotaExceededError' || e.code === 22) {
          if (pending.length > 1) {
            pending.pop();
          } else {
            break;
          }
        } else {
          break;
        }
      }
    }

    return false;
  }

  function openHistoryDB() {
    if (historyDbPromise) return historyDbPromise;

    if (!window.indexedDB) {
      return Promise.reject(new Error('IndexedDB is not supported'));
    }

    historyDbPromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(HISTORY_DB_NAME, HISTORY_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
          db.createObjectStore(HISTORY_STORE_NAME, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to open history database'));
      };
    }).catch(error => {
      historyDbPromise = null;
      throw error;
    });

    return historyDbPromise;
  }

  async function readIndexedHistory() {
    const db = await openHistoryDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(HISTORY_STORE_NAME, 'readonly');
      const request = transaction.objectStore(HISTORY_STORE_NAME).getAll();

      request.onsuccess = () => {
        resolve(sortHistory(Array.isArray(request.result) ? request.result : []));
      };
      request.onerror = () => {
        reject(request.error || new Error('Failed to read history'));
      };
      transaction.onerror = () => {
        reject(transaction.error || new Error('Failed to read history'));
      };
    });
  }

  async function putIndexedHistory(entry) {
    const db = await openHistoryDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      transaction.objectStore(HISTORY_STORE_NAME).put(entry);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        reject(transaction.error || new Error('Failed to save history'));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error('Failed to save history'));
      };
    });
  }

  async function replaceIndexedHistory(history) {
    const db = await openHistoryDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(HISTORY_STORE_NAME);

      try {
        store.clear();
        history.forEach(entry => store.put(entry));
      } catch (error) {
        reject(error);
        return;
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        reject(transaction.error || new Error('Failed to migrate history'));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error('Failed to migrate history'));
      };
    });
  }

  async function clearIndexedHistory() {
    const db = await openHistoryDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      transaction.objectStore(HISTORY_STORE_NAME).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        reject(transaction.error || new Error('Failed to clear history'));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error('Failed to clear history'));
      };
    });
  }

  async function getHistory() {
    try {
      const history = await readIndexedHistory();

      if (history.length > 0) {
        return history;
      }

      const legacyHistory = readLegacyHistory();
      if (legacyHistory.length > 0) {
        await replaceIndexedHistory(legacyHistory);
        localStorage.removeItem(HISTORY_KEY);
        return legacyHistory;
      }

      return [];
    } catch (e) {
      return readLegacyHistory();
    }
  }

  async function saveToHistory(entry) {
    const history = await getHistory();
    history.unshift(entry);

    try {
      await putIndexedHistory(entry);
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {
      saveLegacyHistory(history);
    }

    await renderHistory();
  }

  async function clearHistory() {
    try {
      await clearIndexedHistory();
    } catch (e) {
      // Keep the localStorage cleanup below as a fallback for older browsers.
    }

    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {
      // Ignore cleanup errors.
    }

    await renderHistory();
  }

  async function deleteHistoryEntry(id) {
    const history = await getHistory();
    const updated = history.filter(historyEntry => String(historyEntry.id) !== String(id));

    try {
      await replaceIndexedHistory(updated);
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {
      saveLegacyHistory(updated);
    }

    await renderHistory();
  }

  async function renderHistory() {
    const panel = $('#panel-history');
    if (!panel) return;
    const list = $('.history-list', panel);
    if (!list) return;

    const history = await getHistory();

    if (history.length === 0) {
      list.innerHTML = '<div class="history-empty" style="grid-column:1/-1"><div class="image-empty-icon"><svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/></svg></div><h3>暂无记录</h3><p>生成图片后记录将显示在这里</p></div>';
      return;
    }

    list.innerHTML = history.map(entry => {
      const date = new Date(entry.timestamp);
      const isToday = new Date().toDateString() === date.toDateString();
      const timeLabel = isToday
        ? '今天 ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
        : (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
      const thumbStyle = entry.thumbnail
        ? 'background-image:url(\'' + entry.thumbnail + '\');background-size:cover;background-position:center;cursor:pointer'
        : '';

      return '<article class="history-card" data-id="' + entry.id + '" data-thumbnail="' + (entry.thumbnail || '') + '"><div class="history-thumb" style="' + thumbStyle + '"></div><div class="history-info"><h3>' + (entry.prompt || '未命名') + '</h3><p>' + entry.mode + ' · ' + entry.count + ' 张 · ' + entry.cost + '</p><span>' + timeLabel + ' · ' + entry.ratio + ' · ' + entry.format + '</span></div><button type="button" class="history-delete" data-id="' + entry.id + '" title="删除记录">&times;</button></article>';
    }).join('');

    $$('.history-thumb', list).forEach(thumb => {
      thumb.addEventListener('click', e => {
        e.stopPropagation();
        const card = thumb.closest('.history-card');
        const thumbnail = card?.dataset?.thumbnail;
        if (thumbnail) {
          showImageLightbox(thumbnail);
        }
      });
    });

    $$('.history-delete', list).forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id);
        await deleteHistoryEntry(id);
        showToast('记录已删除', 'info');
      });
    });
  }

  renderHistory();

  const historyPanel = $('#panel-history');
  if (historyPanel) {
    const head = $('.history-head', historyPanel);
    if (head && !head.querySelector('.history-clear-btn')) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'history-clear-btn';
      clearBtn.textContent = '清空记录';
      clearBtn.addEventListener('click', async () => {
        if ((await getHistory()).length === 0) {
          showToast('暂无记录可清空', 'info');
          return;
        }
        const confirmed = await showConfirm('清空记录', '确认清空所有历史记录吗？清空后将无法恢复');
        if (confirmed) {
          await clearHistory();
          showToast('记录已清空', 'success');
        }
      });
      head.appendChild(clearBtn);
    }
  }
})();
