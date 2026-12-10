import { domToPng } from './vendor/modern-screenshot/modern-screenshot.mjs?v=ddfabcc6';

// =========================================================
// Imports and initialization
// =========================================================

(function(){
  // =========================================================
  // LocalStorage keys and state
  // =========================================================

  const STORAGE_KEYS={
    cardStates:'sanga-schedule-button-states-v1',
    filter:'sanga-schedule-filter-settings-v1',
    displayMode:'sanga-schedule-display-mode-v1',
    layout:'sanga-schedule-layout-v1'
  };
  const CARD_STATE_STORAGE_KEY=STORAGE_KEYS.cardStates;
  const FILTER_SETTINGS_STORAGE_KEY=STORAGE_KEYS.filter;
  const DISPLAY_MODE_STORAGE_KEY=STORAGE_KEYS.displayMode;
  const LAYOUT_STORAGE_KEY=STORAGE_KEYS.layout;
  const STORAGE_CLEAR_KEYS=[
    CARD_STATE_STORAGE_KEY,
    FILTER_SETTINGS_STORAGE_KEY,
    DISPLAY_MODE_STORAGE_KEY,
    LAYOUT_STORAGE_KEY
  ];
  let isStorageAvailable=true;
  let matchStates={};
  const DEFAULT_DISPLAY_MODE='card';
  const DEFAULT_FILTER='all';
  const DEFAULT_LAYOUT='2';
  const LAYOUT_DEFINITIONS={
    '1':{label:'1列', phoneClass:'layout-1'},
    '2':{label:'2列', phoneClass:''},
    '3':{label:'3列', phoneClass:'layout-3'},
    '4':{label:'4列', phoneClass:'layout-4'}
  };
  const VALID_LAYOUTS=Object.keys(LAYOUT_DEFINITIONS);
  const LAYOUT_PHONE_CLASSES=Object.values(LAYOUT_DEFINITIONS).map((definition)=>definition.phoneClass).filter(Boolean);
  const DISPLAY_MODE_DEFINITIONS={
    'card':{label:'通常カード', phoneClass:'mode-card', listClass:'display-mode-card'},
    'compact':{label:'コンパクト', phoneClass:'mode-compact', listClass:'display-mode-compact'}
  };
  const VALID_DISPLAY_MODES=Object.keys(DISPLAY_MODE_DEFINITIONS);
  const DISPLAY_MODE_PHONE_CLASSES=Object.values(DISPLAY_MODE_DEFINITIONS).map((definition)=>definition.phoneClass);
  const DISPLAY_MODE_LIST_CLASSES=Object.values(DISPLAY_MODE_DEFINITIONS).map((definition)=>definition.listClass);
  const FILTER_DEFINITIONS={
    all:{label:'すべて', type:'all'},
    home:{label:'HOME', type:'homeAway', value:'H'},
    away:{label:'AWAY', type:'homeAway', value:'A'},
    'year-2026':{label:'2026', type:'year', value:'2026'},
    'year-2027':{label:'2027', type:'year', value:'2027'},
    tentative:{label:'未確定', type:'tentative'},
    'marked':{label:'枠線あり', type:'stateAny', values:[1,2]},
    'state-1':{label:'赤色枠', type:'state', value:1},
    'state-2':{label:'水色枠', type:'state', value:2},
    'competition-j1':{label:'J1', type:'competition', value:'J1'},
    'competition-emp':{label:'天皇杯', type:'competition', value:'EMP'},
    'competition-lev':{label:'ルヴァン杯', type:'competition', value:'LEV'},
    'competition-acl':{label:'ACL', type:'competition', value:'ACL'}
  };
  const VALID_FILTERS=Object.keys(FILTER_DEFINITIONS);
  const FILTER_LABELS=Object.fromEntries(
    Object.entries(FILTER_DEFINITIONS).map(([key, definition])=>[key, definition.label])
  );
  let activeFilter=DEFAULT_FILTER;

  // =========================================================
  // LocalStorage helpers
  // =========================================================

  function showStorageUnavailableMessage(){
    const message='LocalStorageを利用できないため、タップ状態は保存されません。表示中の見た目のみ切り替わります。';
    const liveNote=document.querySelector('.storage-clear-note');
    if(liveNote) liveNote.textContent=message;
  }

  function readStorageValue(storageKey, fallback=''){
    if(!isStorageAvailable) return fallback;
    try{
      return localStorage.getItem(storageKey) || fallback;
    }catch(e){
      isStorageAvailable=false;
      showStorageUnavailableMessage();
      return fallback;
    }
  }

  function writeStorageValue(storageKey, value){
    if(!isStorageAvailable) return false;
    try{
      localStorage.setItem(storageKey, value);
      return true;
    }catch(e){
      isStorageAvailable=false;
      showStorageUnavailableMessage();
      return false;
    }
  }

  function removeStorageValue(storageKey){
    if(!isStorageAvailable) return false;
    try{
      localStorage.removeItem(storageKey);
      return true;
    }catch(e){
      isStorageAvailable=false;
      showStorageUnavailableMessage();
      return false;
    }
  }

  function readStorageJson(storageKey, fallback, disableStorageOnParseError=false){
    const raw=readStorageValue(storageKey, '');
    if(!raw) return fallback;
    try{
      return JSON.parse(raw) || fallback;
    }catch(e){
      if(disableStorageOnParseError){
        isStorageAvailable=false;
        showStorageUnavailableMessage();
      }
      return fallback;
    }
  }

  function writeStorageJson(storageKey, value){
    return writeStorageValue(storageKey, JSON.stringify(value));
  }

  // =========================================================
  // Match card state handling
  // =========================================================

  function normalizeMatchState(value){
    const state=Number(value || 0);
    return [0,1,2].includes(state) ? state : 0;
  }

  function normalizeStoredMatchStates(value){
    if(!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).map(([id, state])=>[id, normalizeMatchState(state)]).filter(([, state])=>state !== 0)
    );
  }

  function readStoredStates(){
    return normalizeStoredMatchStates(readStorageJson(CARD_STATE_STORAGE_KEY, {}, true));
  }

  function writeStoredStates(){
    return writeStorageJson(CARD_STATE_STORAGE_KEY, matchStates);
  }

  function applyMatchState(button, state){
    const normalized=normalizeMatchState(state);
    button.dataset.state=String(normalized);
    button.setAttribute('aria-pressed', normalized ? 'true' : 'false');
  }

  function escapeSelectorValue(value){
    if(window.CSS && typeof window.CSS.escape==='function') return CSS.escape(value);
    return String(value).replace(/\\/g,'\\\\').replace(/"/g,'\\"');
  }

  function syncMatchState(id, state){
    document.querySelectorAll(`.match[data-id="${escapeSelectorValue(id)}"]`).forEach(button=>{
      applyMatchState(button, state);
    });
  }

  function initializeMatchStates(root=document){
    root.querySelectorAll('.match[data-id]').forEach(button=>{
      applyMatchState(button, matchStates[button.dataset.id]);
    });
  }

  matchStates=readStoredStates();
  initializeMatchStates();

  document.addEventListener('click',(event)=>{
    const button=event.target.closest('.match[data-id]');
    if(!button) return;
    const id=button.dataset.id;
    const next=(normalizeMatchState(button.dataset.state)+1)%3;
    matchStates[id]=next;
    syncMatchState(id, next);
    writeStoredStates();
    applyScheduleFilter();
  });

  // =========================================================
  // Help dialog, settings panel, and share image controls
  // =========================================================

  const helpButton=document.querySelector('.help-button');
  const helpPanel=document.querySelector('.help-panel');
  const helpOverlay=document.querySelector('.help-overlay');
  const helpClose=document.querySelector('.help-close');
  const settingsButton=document.querySelector('.settings-button');
  const settingsPanel=document.querySelector('.settings-panel');
  const settingsClose=document.querySelector('.settings-close');
  const settingsTitle=document.querySelector('#settings-title');
  const screenshotExitButton=document.querySelector('.screenshot-exit-button');
  const screenshotShareNote=document.querySelector('.screenshot-share-note');
  const screenshotModeLive=document.querySelector('.screenshot-mode-live');
  const shareActions=document.querySelector('.share-image-actions');
  const shareGenerateButtons=Array.from(document.querySelectorAll('.share-generate-button'));
  const shareSaveLink=document.querySelector('.share-save-link');
  const shareSaveHelp=document.querySelector('.share-save-help');
  const shareStatus=document.querySelector('.share-status');
  const shareProgress=document.querySelector('.share-progress');
  const sharePreview=document.querySelector('.share-preview');
  const sharePreviewImage=document.querySelector('.share-preview-image');
  const shareCaptureTarget=document.querySelector('[data-share-capture-target]');
  let isScreenshotMode=false;
  let isGeneratingShareImage=false;
  let shareGenerationState='idle';
  const PANEL_CLOSE_DELAY_MS=240;

  function openHelp(){
    if(!helpPanel || !helpOverlay || !helpButton) return;
    closeSettings(false);
    helpOverlay.hidden=false;
    helpPanel.hidden=false;
    requestAnimationFrame(()=>helpPanel.classList.add('is-open'));
    helpButton.setAttribute('aria-expanded','true');
    helpClose && helpClose.focus();
  }

  function closeHelp(returnFocus=true){
    if(!helpPanel || !helpOverlay || !helpButton) return;
    helpPanel.classList.remove('is-open');
    helpButton.setAttribute('aria-expanded','false');
    window.setTimeout(()=>{
      helpPanel.hidden=true;
      if(!settingsPanel || settingsPanel.hidden) helpOverlay.hidden=true;
      if(returnFocus) helpButton.focus();
    }, PANEL_CLOSE_DELAY_MS);
  }

  function openSettings(){
    if(!settingsPanel || !helpOverlay || !settingsButton) return;
    closeHelp(false);
    helpOverlay.hidden=false;
    settingsPanel.hidden=false;
    requestAnimationFrame(()=>settingsPanel.classList.add('is-open'));
    settingsButton.setAttribute('aria-expanded','true');
    (settingsTitle || settingsClose || settingsPanel).focus();
  }

  function closeSettings(returnFocus=true){
    if(!settingsPanel || !helpOverlay || !settingsButton) return;
    settingsPanel.classList.remove('is-open');
    settingsButton.setAttribute('aria-expanded','false');
    window.setTimeout(()=>{
      settingsPanel.hidden=true;
      if(!helpPanel || helpPanel.hidden) helpOverlay.hidden=true;
      if(returnFocus) settingsButton.focus();
    }, PANEL_CLOSE_DELAY_MS);
  }

  function prefersReducedMotion(){
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function waitForLayout(){
    return new Promise(resolve=>{
      requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
  }

  function scrollToShareTop(){
    const behavior=prefersReducedMotion() ? 'auto' : 'smooth';
    if(phoneEl && typeof phoneEl.scrollIntoView === 'function'){
      phoneEl.scrollIntoView({block:'start', behavior});
      return;
    }
    window.scrollTo({top:0, behavior});
  }

  function forceClosePanels(){
    if(helpPanel){
      helpPanel.classList.remove('is-open');
      helpPanel.hidden=true;
    }
    if(settingsPanel){
      settingsPanel.classList.remove('is-open');
      settingsPanel.hidden=true;
    }
    if(helpButton) helpButton.setAttribute('aria-expanded','false');
    if(settingsButton) settingsButton.setAttribute('aria-expanded','false');
    if(helpOverlay) helpOverlay.hidden=true;
  }

  function enterScreenshotMode(){
    if(isScreenshotMode) return;
    isScreenshotMode=true;
    forceClosePanels();
    phoneEl && phoneEl.classList.add('is-screenshot-mode');
    setShareGenerationState(shareGenerationState);
    if(screenshotShareNote) screenshotShareNote.hidden=false;
    if(shareActions) shareActions.hidden=false;
    if(screenshotExitButton) screenshotExitButton.hidden=false;
    if(screenshotModeLive) screenshotModeLive.textContent='画像生成・保存画面に切り替えました。';
  }

  function exitScreenshotMode(returnFocus=false){
    if(!isScreenshotMode) return;
    isScreenshotMode=false;
    phoneEl && phoneEl.classList.remove('is-screenshot-mode','is-share-loading','is-share-success','is-share-error');
    if(screenshotShareNote) screenshotShareNote.hidden=true;
    if(shareActions) shareActions.hidden=true;
    if(screenshotExitButton) screenshotExitButton.hidden=true;
    setShareGenerationState('idle');
    if(screenshotModeLive) screenshotModeLive.textContent='通常表示に戻りました。';
    if(returnFocus){
      const focusTarget=shareGenerateButtons.find(button=>!button.hidden && button.offsetParent !== null) || settingsButton || document.querySelector('.settings-button');
      focusTarget && focusTarget.focus();
    }
  }

  helpButton && helpButton.addEventListener('click',openHelp);
  helpClose && helpClose.addEventListener('click',()=>closeHelp());
  settingsButton && settingsButton.addEventListener('click',openSettings);
  settingsClose && settingsClose.addEventListener('click',()=>closeSettings());
  screenshotExitButton && screenshotExitButton.addEventListener('click',()=>exitScreenshotMode(true));

  // =========================================================
  // Share image mode
  // =========================================================

  function setShareGenerationState(state){
    shareGenerationState=['idle','loading','success','error'].includes(state) ? state : 'idle';
    isGeneratingShareImage=shareGenerationState==='loading';
    if(phoneEl){
      phoneEl.setAttribute('data-share-generation-state', shareGenerationState);
      phoneEl.classList.toggle('is-share-loading', shareGenerationState==='loading');
      phoneEl.classList.toggle('is-share-success', shareGenerationState==='success');
      phoneEl.classList.toggle('is-share-error', shareGenerationState==='error');
      if(shareGenerationState==='idle') phoneEl.classList.remove('is-share-loading','is-share-success','is-share-error');
    }
    shareGenerateButtons.forEach(button=>{
      button.disabled=isGeneratingShareImage;
      button.setAttribute('aria-busy', isGeneratingShareImage ? 'true' : 'false');
    });
    if(shareProgress) shareProgress.hidden=shareGenerationState!=='loading';
    if(shareSaveLink) shareSaveLink.hidden=shareGenerationState!=='success';
    if(shareSaveHelp) shareSaveHelp.hidden=shareGenerationState!=='success';
    if(sharePreview) sharePreview.hidden=shareGenerationState!=='success';
    if(screenshotShareNote) screenshotShareNote.hidden=!isScreenshotMode;
  }

  function formatShareImageFileName(){
    const now=new Date();
    const year=String(now.getFullYear());
    const month=String(now.getMonth()+1).padStart(2,'0');
    const day=String(now.getDate()).padStart(2,'0');
    return `sanga-schedule-share-${year}${month}${day}.png`;
  }

  function resetShareImageResult(){
    if(shareSaveLink){
      shareSaveLink.hidden=true;
      shareSaveLink.removeAttribute('href');
    }
    if(shareSaveHelp) shareSaveHelp.hidden=true;
    if(sharePreview) sharePreview.hidden=true;
    if(shareProgress) shareProgress.hidden=true;
    if(sharePreviewImage) sharePreviewImage.removeAttribute('src');
  }

  async function generateShareImage(){
    if(isGeneratingShareImage) return;
    if(!shareCaptureTarget){
      if(shareStatus) shareStatus.textContent='画像生成に失敗しました。通常表示に戻って、表示列や絞り込みを変えて再度お試しください。';
      setShareGenerationState('error');
      return;
    }
    if(!isScreenshotMode) enterScreenshotMode();
    else forceClosePanels();
    scrollToShareTop();
    resetShareImageResult();
    setShareGenerationState('loading');
    if(shareStatus) shareStatus.textContent='画像を生成しています…';
    try{
      await waitForLayout();
      if(document.fonts && document.fonts.ready) await document.fonts.ready;
      await waitForLayout();
      // modern-screenshot はリポジトリ内へ静的配置したものを読み込む。
      // ブラウザ内でDOMを描画するだけで、ページのDOMや生成画像を外部へ送らない。
      const dataUrl=await domToPng(shareCaptureTarget, {
        scale:2,
        backgroundColor:'#5b0045'
      });
      const fileName=formatShareImageFileName();
      if(sharePreviewImage) sharePreviewImage.src=dataUrl;
      if(shareSaveLink){
        shareSaveLink.href=dataUrl;
        shareSaveLink.download=fileName;
      }
      setShareGenerationState('success');
      if(shareStatus) shareStatus.textContent='画像を保存できます。';
    }catch(error){
      console.warn('Share image generation failed:', error);
      resetShareImageResult();
      setShareGenerationState('error');
      if(shareStatus) shareStatus.textContent='画像生成に失敗しました。通常表示に戻って、表示列や絞り込みを変えて再度お試しください。';
    }
  }

  shareGenerateButtons.forEach(button=>{
    button.addEventListener('click',generateShareImage);
  });
  helpOverlay && helpOverlay.addEventListener('click',()=>{
    if(helpPanel && !helpPanel.hidden) closeHelp(false);
    if(settingsPanel && !settingsPanel.hidden) closeSettings(false);
  });
  document.addEventListener('keydown',(e)=>{
    if(e.key !== 'Escape') return;
    if(isScreenshotMode) exitScreenshotMode(true);
    else if(settingsPanel && !settingsPanel.hidden) closeSettings();
    else if(helpPanel && !helpPanel.hidden) closeHelp();
  });

  // =========================================================
  // Layout, display mode, and filters
  // =========================================================

  // layout switcher: 1 / 2 / 3 / 4 columns
  const phoneEl=document.querySelector('.phone');
  const layoutButtons=Array.from(document.querySelectorAll('.layout-option'));

  function normalizeLayout(value){
    const layout=String(value);
    return VALID_LAYOUTS.includes(layout) ? layout : DEFAULT_LAYOUT;
  }

  function getLayoutDefinition(layout){
    return LAYOUT_DEFINITIONS[normalizeLayout(layout)] || LAYOUT_DEFINITIONS[DEFAULT_LAYOUT];
  }

  function updatePhoneLayoutClass(layout){
    if(!phoneEl) return;
    const definition=getLayoutDefinition(layout);
    phoneEl.classList.remove(...LAYOUT_PHONE_CLASSES);
    if(definition.phoneClass) phoneEl.classList.add(definition.phoneClass);
  }

  function updateLayoutButtonStates(layout){
    const selected=normalizeLayout(layout);
    layoutButtons.forEach(button=>{
      const active=button.dataset.layout===selected;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setScheduleLayout(mode){
    const selected=normalizeLayout(mode);
    updatePhoneLayoutClass(selected);
    updateLayoutButtonStates(selected);
  }

  setScheduleLayout(readStorageValue(LAYOUT_STORAGE_KEY, DEFAULT_LAYOUT));

  layoutButtons.forEach(button=>{
    button.addEventListener('click',(event)=>{
      event.preventDefault();
      event.stopPropagation();
      const selected=button.dataset.layout || DEFAULT_LAYOUT;
      writeStorageValue(LAYOUT_STORAGE_KEY, selected);
      setScheduleLayout(selected);
    });
  });


  const jsonPreviewList=document.querySelector('[data-json-preview-list]');
  const displayModeButtons=Array.from(document.querySelectorAll('.display-mode-option'));
  let activeDisplayMode=DEFAULT_DISPLAY_MODE;

  function normalizeDisplayMode(value){
    const mode=String(value);
    return VALID_DISPLAY_MODES.includes(mode) ? mode : DEFAULT_DISPLAY_MODE;
  }

  function getDisplayModeDefinition(mode){
    return DISPLAY_MODE_DEFINITIONS[normalizeDisplayMode(mode)] || DISPLAY_MODE_DEFINITIONS[DEFAULT_DISPLAY_MODE];
  }

  function readDisplayModeSettings(){
    const parsed=readStorageJson(DISPLAY_MODE_STORAGE_KEY, null);
    return parsed ? normalizeDisplayMode(parsed.mode) : DEFAULT_DISPLAY_MODE;
  }

  function writeDisplayModeSettings(){
    writeStorageJson(DISPLAY_MODE_STORAGE_KEY, {mode:activeDisplayMode});
  }

  function updatePhoneDisplayModeClass(mode){
    if(!phoneEl) return;
    const definition=getDisplayModeDefinition(mode);
    phoneEl.classList.remove(...DISPLAY_MODE_PHONE_CLASSES);
    phoneEl.classList.add(definition.phoneClass);
  }

  function updateListDisplayModeClass(mode){
    if(!jsonPreviewList) return;
    const definition=getDisplayModeDefinition(mode);
    jsonPreviewList.classList.remove(...DISPLAY_MODE_LIST_CLASSES);
    jsonPreviewList.classList.add(definition.listClass);
  }

  function updateDisplayModeButtonStates(mode){
    const selected=normalizeDisplayMode(mode);
    displayModeButtons.forEach(button=>{
      const active=button.dataset.displayMode===selected;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyDisplayMode(mode){
    activeDisplayMode=normalizeDisplayMode(mode);
    updatePhoneDisplayModeClass(activeDisplayMode);
    updateListDisplayModeClass(activeDisplayMode);
    updateDisplayModeButtonStates(activeDisplayMode);
  }

  activeDisplayMode=readDisplayModeSettings();
  applyDisplayMode(activeDisplayMode);

  displayModeButtons.forEach(button=>{
    button.addEventListener('click',(event)=>{
      event.preventDefault();
      event.stopPropagation();
      applyDisplayMode(button.dataset.displayMode);
      writeDisplayModeSettings();
    });
  });

  const filterButtons=Array.from(document.querySelectorAll('.filter-option'));
  const filterResult=document.querySelector('.filter-result');
  const emptyFilterMessage=document.querySelector('.empty-filter-message');

  function normalizeFilter(value){
    return VALID_FILTERS.includes(String(value)) ? String(value) : DEFAULT_FILTER;
  }

  function getFilterDefinition(filter){
    return FILTER_DEFINITIONS[normalizeFilter(filter)] || FILTER_DEFINITIONS[DEFAULT_FILTER];
  }

  function getFilterLabel(filter){
    return FILTER_LABELS[normalizeFilter(filter)] || FILTER_LABELS[DEFAULT_FILTER];
  }

  function readFilterSettings(){
    const parsed=readStorageJson(FILTER_SETTINGS_STORAGE_KEY, null);
    return parsed ? normalizeFilter(parsed.activeFilter) : DEFAULT_FILTER;
  }

  function writeFilterSettings(){
    writeStorageJson(FILTER_SETTINGS_STORAGE_KEY, {activeFilter});
  }

  function getCardState(card){
    if(!card || !card.dataset.id) return 0;
    return normalizeMatchState(matchStates[card.dataset.id]);
  }

  function getCardCompetition(card){
    return card && card.dataset ? card.dataset.competition || '' : '';
  }

  function doesCardMatchDefinition(card, definition){
    if(!card || !definition) return false;
    const state=getCardState(card);
    switch(definition.type){
      case 'all': return true;
      case 'homeAway': return card.dataset.homeAway === definition.value;
      case 'year': return card.dataset.year === definition.value;
      case 'tentative': return card.dataset.status === 'tentative' || card.dataset.hasCandidates === 'true';
      case 'stateAny': return definition.values.includes(state);
      case 'state': return state === definition.value;
      case 'competition': return getCardCompetition(card) === definition.value;
      default: return true;
    }
  }

  function doesCardMatchFilter(card){
    return doesCardMatchDefinition(card, getFilterDefinition(activeFilter));
  }

  function updateYearHeadingVisibility(){
    if(!jsonPreviewList) return;
    const children=Array.from(jsonPreviewList.children);
    children.forEach((child, index)=>{
      if(!child.classList.contains('json-preview-year')) return;
      let hasVisibleCard=false;
      for(let i=index+1;i<children.length;i+=1){
        const next=children[i];
        if(next.classList.contains('json-preview-year')) break;
        if(next.classList.contains('json-preview-match') && !next.hidden && next.matches(':not([hidden])')){
          hasVisibleCard=true;
          break;
        }
      }
      child.hidden=!hasVisibleCard;
    });
  }

  function getScheduleCards(){
    return Array.from(document.querySelectorAll('.json-preview-match'));
  }

  function updateCardVisibility(cards){
    let visibleCount=0;
    cards.forEach(card=>{
      const visible=doesCardMatchFilter(card);
      card.hidden=!visible;
      if(visible) visibleCount+=1;
    });
    return visibleCount;
  }

  function updateFilterButtonStates(){
    filterButtons.forEach(button=>{
      button.setAttribute('aria-pressed', button.dataset.filter === activeFilter ? 'true' : 'false');
    });
  }

  function updateFilterResult(count){
    if(filterResult){
      filterResult.textContent=count === 0
        ? '該当する試合はありません。'
        : `${activeFilter === 'all' ? '' : `${getFilterLabel(activeFilter)}：`}${count}件を表示しています。`;
    }
    if(emptyFilterMessage){
      // カードがまだ無い（matches.json の取得前）は出さない。出すと空の一覧の下に
      // 約77pxの注記が先に現れ、取得後に消えて下の文が二度動く。
      emptyFilterMessage.hidden=getScheduleCards().length === 0 || count !== 0;
    }
  }

  function applyScheduleFilter(){
    const cards=getScheduleCards();
    const visibleCount=updateCardVisibility(cards);
    updateYearHeadingVisibility();
    updateFilterButtonStates();
    updateFilterResult(visibleCount);
  }

  activeFilter=readFilterSettings();
  applyScheduleFilter();

  filterButtons.forEach(button=>{
    button.addEventListener('click',(event)=>{
      event.preventDefault();
      event.stopPropagation();
      activeFilter=normalizeFilter(button.dataset.filter);
      writeFilterSettings();
      applyScheduleFilter();
    });
  });

  // =========================================================
  // LocalStorage reset
  // =========================================================

  const storageClearButton=document.querySelector('.storage-clear');
  const storageClearNote=document.querySelector('.storage-clear-note');

  function clearAllStoredSettings(){
    STORAGE_CLEAR_KEYS.forEach(removeStorageValue);
  }

  function resetUiStateAfterStorageClear(){
    matchStates={};
    initializeMatchStates();
    setScheduleLayout(DEFAULT_LAYOUT);
    applyDisplayMode(DEFAULT_DISPLAY_MODE);
    activeFilter=DEFAULT_FILTER;
    applyScheduleFilter();
  }

  storageClearButton && storageClearButton.addEventListener('click',()=>{
    clearAllStoredSettings();
    resetUiStateAfterStorageClear();
    if(storageClearNote){
      storageClearNote.textContent='このページの保存内容、表示列、表示モード、絞り込み条件を削除しました。';
    }
  });


  // =========================================================
  // JSON loading and match card rendering
  // =========================================================

  const weekdayLabels=['SUN','MON','TUE','WED','THU','FRI','SAT'];

  // 試合日は固定の暦日なので、端末のタイムゾーンで変わってはいけない。
  // 以前は JST の瞬間を作ってから端末のタイムゾーンで読み出しており、
  // 日本より西の地域では1日前の日付と曜日が出ていた。
  // 月日は文字列から直接取り、曜日だけUTC基準で計算する。
  function formatDateParts(value){
    if(!value) return null;
    const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if(!parts) return null;
    const [, year, month, day]=parts.map(Number);
    const date=new Date(Date.UTC(year, month-1, day));
    if(Number.isNaN(date.getTime())) return null;
    const weekday=date.getUTCDay();
    return {
      main:`${month}.${day}`,
      weekday:weekdayLabels[weekday],
      weekdayClass:weekday===0 ? 'sun' : weekday===6 ? 'sat' : ''
    };
  }

  function createHaLabel(label){
    const ha=document.createElement('span');
    ha.className='ha';
    ha.setAttribute('aria-hidden','true');
    label.split('').forEach(letter=>{
      const span=document.createElement('span');
      span.textContent=letter;
      ha.append(span);
    });
    return ha;
  }

  function applyCompactDateClass(main, parts){
    if(parts && parts.main.length >= 5){
      main.classList.add('compact-date');
    }
  }

  // 開始時刻は日付と同じ欄に出す。時刻が未定の試合（kickoff_time が空）は
  // 「未定」と書かず、時刻の行そのものを出さない。
  function formatKickoffTime(value){
    const text=String(value || '').trim();
    return /^\d{1,2}:\d{2}$/.test(text) ? text : '';
  }

  function createKickoffTime(match){
    const time=formatKickoffTime(match.kickoff_time);
    if(!time) return null;
    const element=document.createElement('i');
    element.className='time';
    element.textContent=time;
    return element;
  }

  function createDateContent(match){
    const date=document.createElement('span');
    date.className='date';
    const candidates=Array.isArray(match.date_candidates) ? match.date_candidates : [];
    const dateValues=match.match_date ? [match.match_date] : candidates;
    if(match.status==='tentative' || candidates.length){
      date.classList.add('tentative-date');
    }
    const kickoff=createKickoffTime(match);
    if(kickoff){
      date.classList.add('has-time');
    }
    if(dateValues.length > 1){
      const range=document.createElement('span');
      range.className='range';
      dateValues.forEach(value=>{
        const parts=formatDateParts(value);
        if(!parts) return;
        const item=document.createElement('span');
        const main=document.createElement('b');
        main.className='main';
        main.textContent=parts.main;
        applyCompactDateClass(main, parts);
        const sub=document.createElement('i');
        sub.className=parts.weekdayClass ? `sub ${parts.weekdayClass}` : 'sub';
        sub.textContent=parts.weekday;
        item.append(main, sub);
        range.append(item);
      });
      if(range.children.length){
        date.append(range);
        if(kickoff){
          date.append(kickoff);
        }
        return date;
      }
    }
    const parts=formatDateParts(dateValues[0]);
    const main=document.createElement('b');
    main.className='main';
    main.textContent=parts ? parts.main : '未定';
    applyCompactDateClass(main, parts);
    date.append(main);
    if(parts){
      const sub=document.createElement('i');
      sub.className=parts.weekdayClass ? `sub ${parts.weekdayClass}` : 'sub';
      sub.textContent=parts.weekday;
      date.append(sub);
    }else{
      main.classList.add('small');
    }
    if(kickoff){
      date.append(kickoff);
    }
    return date;
  }

  function getMatchDateYear(match){
    if(match.match_date){
      return match.match_date.slice(0, 4);
    }
    if(Array.isArray(match.date_candidates) && match.date_candidates.length > 0){
      return match.date_candidates[0].slice(0, 4);
    }
    const roundNumber=String(match.round || '').match(/\d+/);
    if(roundNumber){
      return Number(roundNumber[0]) <= 20 ? '2026' : '2027';
    }
    return '';
  }

  function createYearHeading(year){
    const heading=document.createElement('div');
    heading.className='year json-preview-year';
    heading.dataset.year=year;
    const label=document.createElement('span');
    label.textContent=year;
    heading.append(label);
    return heading;
  }

  function createJsonPreviewItems(matches){
    const items=[];
    let currentYear='';
    matches.forEach(match=>{
      const year=getMatchDateYear(match);
      if(year && year !== currentYear){
        items.push(createYearHeading(year));
        currentYear=year;
      }
      items.push(createJsonMatchCard(match));
    });
    return items;
  }

  function getVisibleNoteLabel(note){
    const text=String(note || '').trim();
    const match=text.match(/^※\d+/);
    return match ? match[0] : '';
  }

  function getHaDisplayText(match){
    if(match.home_away==='H') return 'HOME';
    if(match.home_away==='A') return 'AWAY';
    return '';
  }

  function getCompetitionBadgeText(match){
    const competition=String(match.competition || '').trim();
    const labels={
      J1:'J1',
      EMP:'天皇杯',
      LEV:'ルヴァン',
      ACL:'ACL',
      FRI:'TM'
    };
    return labels[competition] || '';
  }

  // 大会名はカード右上のリボンが示すので、節からは落とす。
  // 「第1戦」「第2戦」は丸数字にして、狭い表示列でも節が省略されないようにする。
  const ROUND_LEG_LABELS={'第1戦':'①', '第2戦':'②'};

  function getCardRoundTitle(match){
    const title=String(match.share_title || match.round || '節未定').trim();
    const prefixes=[
      '天皇杯 ',
      'ルヴァン杯 ',
      'JリーグYBCルヴァンカップ ',
      '2026/27 JリーグYBCルヴァンカップ ',
      'ACL '
    ];
    let text=title;
    for(const prefix of prefixes){
      if(text.startsWith(prefix)){
        text=text.slice(prefix.length).trim() || title;
        break;
      }
    }
    Object.keys(ROUND_LEG_LABELS).forEach(leg=>{
      text=text.replace(new RegExp(`\\s*${leg}$`), ROUND_LEG_LABELS[leg]);
    });
    return text;
  }

  function getDisplayOpponentName(match){
    const opponent=String(match.opponent || '').trim();
    const aliases={
      'FC町田ゼルビア':'町田'
    };
    return aliases[opponent] || opponent || '対戦相手未定';
  }

  function createJsonMatchCard(match){
    const homeAway=match.home_away==='H' ? 'home' : match.home_away==='A' ? 'away' : '';
    const haText=getHaDisplayText(match);
    const displayOpponent=getDisplayOpponentName(match);
    const competitionBadgeText=getCompetitionBadgeText(match);
    const hasOpponentLogo=Boolean(match.opponent_code) && String(match.opponent || '').trim() !== '未定';
    const button=document.createElement('button');
    button.type='button';
    button.className=`match json-preview-match ${homeAway}`;
    if(hasOpponentLogo){
      button.classList.add(`logo-${match.opponent_code}`);
    }else{
      button.classList.add('no-logo');
    }
    button.dataset.id=match.id || '';
    button.dataset.jsonId=match.id || '';
    button.dataset.homeAway=match.home_away || '';
    button.dataset.year=getMatchDateYear(match);
    button.dataset.status=match.status || '';
    button.dataset.competition=match.competition || '';
    button.dataset.hasCandidates=Array.isArray(match.date_candidates) && match.date_candidates.length > 0 ? 'true' : 'false';
    if(match.competition && match.competition !== 'J1'){
      button.classList.add('cup-match');
    }
    if(!match.home_away){
      button.classList.add('neutral-match');
    }
    applyMatchState(button, matchStates[button.dataset.id]);
    const cardTitle=getCardRoundTitle(match);
    const noteLabel=getVisibleNoteLabel(match.note);
    const noteDescription=match.note ? ` ${match.note}` : '';
    const kickoffLabel=formatKickoffTime(match.kickoff_time);
    const kickoffDescription=kickoffLabel ? ` ${kickoffLabel}キックオフ` : '';
    button.setAttribute('aria-label',`${cardTitle} ${match.home_away_label || haText || 'HOME/AWAY未定'} ${displayOpponent} ${match.venue || '会場未定'}${kickoffDescription}${noteDescription} 日程カード`);

    const inner=document.createElement('span');
    inner.className='match-inner';

    const meta=document.createElement('span');
    meta.className='meta';
    const sec=document.createElement('span');
    sec.className='sec';
    sec.textContent=cardTitle;
    const team=document.createElement('span');
    team.className='team';
    team.textContent=displayOpponent;
    const place=document.createElement('span');
    place.className='place';
    place.textContent=match.venue || '会場未定';
    meta.append(sec, team, place);

    inner.append(createHaLabel(haText), meta, createDateContent(match));
    button.append(inner);
    if(competitionBadgeText){
      const competitionBadge=document.createElement('span');
      competitionBadge.className=`competition-ribbon competition-${String(match.competition || '').toLowerCase()}`;
      competitionBadge.textContent=competitionBadgeText;
      button.append(competitionBadge);
    }
    if(noteLabel){
      const note=document.createElement('span');
      note.className='note';
      note.textContent=noteLabel;
      note.title=match.note;
      note.setAttribute('aria-label', match.note);
      button.append(note);
    }
    return button;
  }

  async function fetchJsonPreviewData(){
    // ?v= は tools/asset-versions.mjs が matches.json の内容ハッシュへ書き換える。
    const dataPath='data/matches.json?v=792b8619';
    const response=await fetch(dataPath);
    if(!response.ok) throw new Error(`HTTP ${response.status}`);
    const data=await response.json();
    return {data, dataPath};
  }


  async function renderJsonPreview(){
    if(!jsonPreviewList) return;
    try{
      const {data, dataPath}=await fetchJsonPreviewData();
      // is_visible が false の試合（敗退で無くなった勝ち上がり枠など）は出さない。
      // 行は matches.json に残す（購読フィードの墓標の期限を試合日から決めるため）。
      const matches=(Array.isArray(data.matches) ? data.matches : []).filter(match=>match.is_visible!==false);
      jsonPreviewList.replaceChildren(...createJsonPreviewItems(matches));
      jsonPreviewList.removeAttribute('aria-busy');
      initializeMatchStates(jsonPreviewList);
      applyScheduleFilter();
    }catch(error){
      jsonPreviewList.replaceChildren();
      jsonPreviewList.removeAttribute('aria-busy');
      if(emptyFilterMessage) emptyFilterMessage.hidden=false;
      console.warn('JSON schedule rendering failed:', error);
    }
  }

  renderJsonPreview();

})();
