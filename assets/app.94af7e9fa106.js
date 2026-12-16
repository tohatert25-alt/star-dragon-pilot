
(() => {
  'use strict';
  const keys = { profile:'star-dragon.hero.v1', progress:'star-dragon.reading.v1', flow:'star-dragon.flow.v2', release:'star-dragon.release.v1', voteToken:'star-dragon.vote-token.v1' };
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || 'null') || fallback; } catch (_) { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} };
  const validAvatars = ['cloak','hat'];
  const validPaths = ['crystal','victor','tower'];
  const cleanName = value => String(value || '').trim().replace(/\s+/g,' ').slice(0,24);
  const savedProfile = read(keys.profile, {});
  let profile = { avatar:validAvatars.includes(savedProfile.avatar) ? savedProfile.avatar : '', name:cleanName(savedProfile.name), complete:savedProfile.complete === true };
  const savedFlow = read(keys.flow, {});
  let flow = { riddleVisited:savedFlow.riddleVisited === true, riddleSolved:savedFlow.riddleSolved === true, accepted:savedFlow.accepted === true, path:validPaths.includes(savedFlow.path) ? savedFlow.path : '', lastAnswer:['blue','red','green','white'].includes(savedFlow.lastAnswer) ? savedFlow.lastAnswer : '' };
  if (flow.path) { flow.riddleSolved = true; flow.accepted = true; }
  if (flow.riddleSolved) { flow.riddleVisited = true; flow.lastAnswer = 'green'; }
  if (!flow.riddleSolved) flow.accepted = false;
  const savedProgress = read(keys.progress, {});
  let completedChapters = Number.isInteger(savedProgress.completed) ? Math.max(0,Math.min(9,savedProgress.completed)) : 0;
  const saveFlow = () => write(keys.flow,flow);
  const hasHero = () => profile.complete && validAvatars.includes(profile.avatar) && !!cleanName(profile.name);
  const byId = id => document.getElementById(id);
  const form = byId('hero-form');
  const nameInput = byId('hero-name');
  const slides = Array.from(document.querySelectorAll('.avatar'));
  const answers = Array.from(document.querySelectorAll('.answer'));
  const pathChoices = Array.from(document.querySelectorAll('.path-choice'));
  const mapNodes = Array.from(document.querySelectorAll('.map-node'));
  const branchStatistics = byId('branch-statistics');
  const branchVoteEndpoint = 'https://star-dragon-pilot.steadyledge512.chatgpt.site/api/branch-vote';
  const branchPollId = ['127.0.0.1','localhost'].includes(location.hostname) ? 'qa-crossroads' : 'chapter-1-crossroads';
  let branchStatsRequest = 0;
  let branchStatsExpanded = false;
  const branchStatsToggle = byId('show-branch-stats');
  function closeBranchStatistics() {
    branchStatsRequest++;
    branchStatsExpanded = false;
    branchStatistics.hidden = true;
    branchStatsToggle.setAttribute('aria-expanded','false');
    branchStatsToggle.querySelector('span').textContent = 'Показать статистику';
  }
  branchStatsToggle.addEventListener('click', () => {
    if (!flow.path) return;
    if (branchStatsExpanded) { closeBranchStatistics(); return; }
    branchStatsExpanded = true;
    branchStatsToggle.setAttribute('aria-expanded','true');
    branchStatsToggle.querySelector('span').textContent = 'Скрыть статистику';
    void syncBranchStatistics(true,true);
  });
  let branchVoterToken = read(keys.voteToken,'');
  function getBranchVoterToken() {
    if (!/^[a-f0-9]{48}$/.test(branchVoterToken)) {
      branchVoterToken = Array.from(crypto.getRandomValues(new Uint8Array(24)),value=>value.toString(16).padStart(2,'0')).join('');
      write(keys.voteToken,branchVoterToken);
    }
    return branchVoterToken;
  }
  async function syncBranchStatistics(scrollToResults = false, revealResults = true) {
    // Never request or reveal aggregate data before the reader makes a choice.
    if (!flow.path || (revealResults && !branchStatsExpanded)) return;
    const requestId = ++branchStatsRequest;
    const requestedChoice = flow.path;
    const refresh = byId('branch-stats-refresh');
    if (revealResults) {
      branchStatistics.hidden = false;
      byId('branch-stats-rows').hidden = true;
      byId('branch-vote-total').hidden = true;
      refresh.hidden = true;
      refresh.disabled = true;
      byId('branch-stats-status').textContent = 'Загружаем общую статистику…';
      if (scrollToResults && currentRoute === 'crossroads') branchStatistics.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),12000);
    try {
      const response = await fetch(branchVoteEndpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',Authorization:'Bearer '+getBranchVoterToken()},body:JSON.stringify({choice:requestedChoice,pollId:branchPollId}),signal:controller.signal});
      if (!response.ok) throw new Error('Vote service unavailable');
      const data = await response.json();
      if (!data || !validPaths.includes(data.choice) || !Number.isSafeInteger(data.total) || data.total<1 || !data.counts || !data.percentages || validPaths.some(path=>!Number.isSafeInteger(data.counts[path]) || data.counts[path]<0 || !Number.isFinite(data.percentages[path]) || data.percentages[path]<0 || data.percentages[path]>100) || validPaths.reduce((sum,path)=>sum+data.counts[path],0)!==data.total) throw new Error('Invalid vote results');
      if (requestId !== branchStatsRequest || !flow.path) return;
      if (flow.path !== data.choice) { flow.path = data.choice; saveFlow(); paintPaths(); }
      if (!revealResults || !branchStatsExpanded) return;
      const number = new Intl.NumberFormat('ru',{maximumFractionDigits:1});
      for (const path of validPaths) {
        byId('percentage-'+path).textContent = number.format(data.percentages[path])+'%';
        byId('bar-'+path).style.width = data.percentages[path]+'%';
        const row = branchStatistics.querySelector('[data-result="'+path+'"]');
        row.classList.toggle('is-yours',data.choice===path);
        row.querySelector('.your-branch').hidden = data.choice!==path;
      }
      byId('branch-stats-status').textContent = requestedChoice!==data.choice ? 'Первый выбор этого браузера уже учтён. Он остаётся прежним.' : 'Твой голос учтён в общей статистике.';
      byId('branch-stats-rows').hidden = false;
      const word = {one:'голос',few:'голоса',many:'голосов',other:'голоса'}[new Intl.PluralRules('ru').select(data.total)];
      byId('branch-vote-total').textContent = 'Всего '+new Intl.NumberFormat('ru').format(data.total)+' '+word;
      byId('branch-vote-total').hidden = false;
      refresh.textContent = 'Обновить статистику';
      if (scrollToResults && currentRoute==='crossroads') { branchStatistics.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); byId('branch-stats-title').focus({preventScroll:true}); }
    } catch (_) {
      if (requestId !== branchStatsRequest || !flow.path || !revealResults || !branchStatsExpanded) return;
      byId('branch-stats-status').textContent = 'Твой выбор сохранён. Пока не удалось загрузить общую статистику. Попробуй ещё раз.';
      refresh.textContent = 'Повторить';
    } finally {
      clearTimeout(timeout);
      if (requestId===branchStatsRequest && flow.path && revealResults && branchStatsExpanded) {refresh.hidden=false;refresh.disabled=false;}
    }
  }
  byId('branch-stats-refresh').addEventListener('click',()=>syncBranchStatistics());

  let currentAvatar = Math.max(0,validAvatars.indexOf(profile.avatar));
  let currentRoute = '';
  let profileReturnRoute = 'map';
  let revealTimer = null;
  let mapAnimation = 0;
  let mapDistance = null;
  const selectedAvatar = () => form.querySelector('input[name="avatar"]:checked')?.value || '';
  const menu = byId('site-menu');
  const menuToggle = byId('menu-toggle');
  const pageBack = byId('page-back');
  const pageForward = byId('page-forward');
  let pageBackTarget = null;
  let pageForwardTarget = null;
  const routeNames = {home:'Главная приложения',map:'Карта путешествия',journey:'Загадка кристалла',next:'Готовность к пути',crossroads:'Перепутье',ending:'Продолжение истории',hero:'Выбор героя',profile:'Твой герой'};
  function refreshPageArrows() {
    pageBackTarget = null;
    pageForwardTarget = null;
    if (['hero','profile'].includes(currentRoute)) {
      pageBackTarget = hasHero() ? profileReturnRoute : 'home';
      if (validAvatars.includes(selectedAvatar()) && cleanName(nameInput.value)) pageForwardTarget = '@save-profile';
    } else if (currentRoute === 'map') {
      pageBackTarget = 'home';
      pageForwardTarget = hasHero() ? 'journey' : 'hero';
    } else if (currentRoute === 'journey') {
      pageBackTarget = 'map';
      if (flow.riddleSolved && !byId('riddle-continue').disabled) pageForwardTarget = flow.accepted ? 'crossroads' : 'next';
    } else if (currentRoute === 'next') {
      pageBackTarget = 'journey';
    } else if (currentRoute === 'crossroads') {
      pageBackTarget = 'journey';
      if (flow.path) pageForwardTarget = 'ending';
    } else if (currentRoute === 'ending') {
      pageBackTarget = 'crossroads';
    } else if (currentRoute === 'chapter') {
      pageBackTarget = 'map';
    }
    pageBack.disabled = !pageBackTarget;
    pageForward.disabled = !pageForwardTarget;
    pageBack.title = pageBackTarget ? 'Назад: ' + (routeNames[pageBackTarget] || 'Предыдущий этап') : 'Предыдущего этапа нет';
    pageForward.title = pageForwardTarget === '@save-profile' ? (hasHero() ? 'Сохранить героя' : 'Создать героя и открыть карту') : pageForwardTarget ? 'Вперёд: ' + routeNames[pageForwardTarget] : currentRoute === 'journey' && !flow.riddleSolved ? 'Сначала ответь на загадку' : currentRoute === 'next' ? 'Нажми «Готов», чтобы продолжить' : currentRoute === 'crossroads' && !flow.path ? 'Сначала выбери путь' : 'Следующий этап пока недоступен';
  }
  pageBack.addEventListener('click', () => { if (!pageBack.disabled && pageBackTarget) go(pageBackTarget); });
  pageForward.addEventListener('click', () => {
    if (pageForward.disabled || !pageForwardTarget) return;
    if (pageForwardTarget === '@save-profile') form.requestSubmit();
    else go(pageForwardTarget);
  });

  let menuUsesFallback = false;
  function closeMenu() {
    if (typeof menu.close === 'function') { if (menu.open) menu.close(); }
    else menu.removeAttribute('open');
    byId('menu-scrim').hidden = true;
    document.documentElement.classList.remove('menu-fallback-open');
    menuToggle.setAttribute('aria-expanded','false');
  }
  function openMenu() {
    refreshMenu();
    menuUsesFallback = typeof menu.showModal !== 'function';
    if (!menuUsesFallback) menu.showModal();
    else {
      menu.setAttribute('open','');
      menu.classList.add('is-fallback');
      byId('menu-scrim').hidden = false;
      document.documentElement.classList.add('menu-fallback-open');
      byId('menu-close').focus();
    }
    menuToggle.setAttribute('aria-expanded','true');
  }
  function go(route) { closeMenu(); if (location.hash === '#' + route) showScreen(); else location.hash = route; }
  function refreshMenu() {
    byId('menu-profile-label').textContent = hasHero() ? 'Изменить персонажа' : 'Выбрать персонажа';
    byId('nav-riddle').hidden = !flow.riddleVisited;
    byId('nav-riddle-status').textContent = flow.riddleSolved ? 'Просмотр' : 'Продолжить';
    byId('nav-crossroads').hidden = !flow.accepted;
    byId('nav-crossroads-status').textContent = flow.path ? 'Просмотр' : 'Выбрать путь';
    document.querySelectorAll('[data-nav]').forEach(button => {
      if (button.dataset.nav === currentRoute) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    byId('menu-review-hint').hidden = !flow.riddleSolved && !flow.path;
  }
  menuToggle.addEventListener('click', () => {
    if (menu.hasAttribute('open')) closeMenu();
    else openMenu();
  });
  byId('menu-close').addEventListener('click',closeMenu);
  byId('menu-scrim').addEventListener('click',closeMenu);
  menu.addEventListener('keydown', event => {
    if (!menuUsesFallback) return;
    if (event.key === 'Escape') { event.preventDefault(); closeMenu(); menuToggle.focus(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(menu.querySelectorAll('button:not(:disabled)')).filter(button => !button.hidden && button.getClientRects().length);
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  byId('ending-map').addEventListener('click', () => go('map'));
  menu.addEventListener('close', () => menuToggle.setAttribute('aria-expanded','false'));
  menu.addEventListener('click', event => {
    if (event.target !== menu) return;
    const rect = menu.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeMenu();
  });
  document.querySelectorAll('[data-nav]').forEach(button => button.addEventListener('click', () => go(button.dataset.nav)));
  byId('change-character').addEventListener('click', () => {
    profileReturnRoute = !['hero','profile'].includes(currentRoute) ? currentRoute : 'map';
    go(hasHero() ? 'profile' : 'hero');
  });
  function renderAvatar() {
    slides.forEach((slide,index) => {
      slide.hidden = index !== currentAvatar;
      slide.classList.toggle('is-selected',slide.querySelector('input').checked);
      slide.querySelector('.avatar-choice').textContent = slide.querySelector('input').checked ? 'Облик выбран' : 'Выбрать этот облик';
    });
    byId('avatar-count').textContent = (currentAvatar + 1) + ' из 2';
    document.querySelectorAll('.page-dot').forEach((dot,index) => dot.classList.toggle('active',index === currentAvatar));
  }
  function updateForm() {
    renderAvatar();
    const hasAvatar = validAvatars.includes(selectedAvatar());
    const hasName = !!cleanName(nameInput.value);
    const ready = hasAvatar && hasName;
    byId('done').hidden = !ready;
    byId('done').disabled = !ready;
    byId('ready-hint').hidden = ready;
    byId('ready-hint').querySelector('span').textContent = hasAvatar ? 'Осталось придумать имя' : hasName ? 'Осталось выбрать облик' : 'Выбери облик и введи имя';
    refreshPageArrows();
  }
  function populateForm() {
    nameInput.value = profile.name;
    slides.forEach(slide => { slide.querySelector('input').checked = slide.dataset.avatar === profile.avatar; });
    currentAvatar = Math.max(0,validAvatars.indexOf(profile.avatar));
    const editing = hasHero();
    byId('create-title').innerHTML = editing ? 'Твой герой' : 'Кем ты начнёшь<span>путешествие?</span>';
    byId('done').firstChild.textContent = editing ? 'Сохранить героя' : 'Готово';
    updateForm();
  }
  function browseAvatar(direction) {
    currentAvatar = (currentAvatar + direction + slides.length) % slides.length;
    slides.forEach(slide => { slide.querySelector('input').checked = false; });
    updateForm();
  }
  byId('avatar-prev').addEventListener('click', () => browseAvatar(-1));
  byId('avatar-next').addEventListener('click', () => browseAvatar(1));
  const carousel = document.querySelector('.carousel');
  carousel.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); browseAvatar(event.key === 'ArrowLeft' ? -1 : 1); }
  });
  let touchStart = null;
  carousel.addEventListener('touchstart', event => { if (event.touches.length === 1) touchStart = {x:event.touches[0].clientX,y:event.touches[0].clientY}; },{passive:true});
  carousel.addEventListener('touchend', event => {
    if (!touchStart || !event.changedTouches.length) return;
    const dx = event.changedTouches[0].clientX-touchStart.x;
    const dy = event.changedTouches[0].clientY-touchStart.y;
    touchStart = null;
    if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.5) browseAvatar(dx<0 ? 1 : -1);
  },{passive:true});
  carousel.addEventListener('touchcancel', () => { touchStart=null; },{passive:true});
  form.addEventListener('input',updateForm);
  form.addEventListener('change',updateForm);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!validAvatars.includes(selectedAvatar()) || !cleanName(nameInput.value)) return;
    const editing = hasHero();
    profile = {avatar:selectedAvatar(),name:cleanName(nameInput.value),complete:true};
    write(keys.profile,profile);
    nameInput.blur();
    go(editing ? profileReturnRoute : 'map');
  });
  function paintRiddle(animate = false) {
    clearTimeout(revealTimer);
    const solved = flow.riddleSolved;
    document.querySelector('.answers').classList.toggle('is-solved',solved);
    byId('crystal-stage').classList.toggle('is-correct',solved);
    answers.forEach(answer => {
      const selected = answer.dataset.answer === flow.lastAnswer;
      answer.disabled = solved;
      answer.classList.toggle('is-correct',solved && selected);
      answer.classList.toggle('is-wrong',!solved && selected);
      answer.classList.remove('shake');
      answer.setAttribute('aria-pressed',String(selected));
      answer.querySelector('use').setAttribute('href',!solved && selected ? '#cross' : '#check');
    });
    const feedback = byId('answer-feedback');
    const next = byId('riddle-continue');
    next.hidden = !solved || animate;
    next.disabled = !solved || animate;
    byId('riddle-prompt').textContent = solved ? 'Ты вспомнил свечение кристалла.' : 'Вспомни его свечение и выбери ответ.';
    feedback.className = 'answer-feedback' + (solved ? ' is-success' : flow.lastAnswer ? ' is-error' : '');
    feedback.innerHTML = solved ? '<p><strong>Верно! Кристалл был зелёным.</strong>Твой ответ сохранён. Путь дальше открыт.</p>' : flow.lastAnswer ? '<p>Не совсем. Кристалл светился другим цветом.<br>Попробуй ещё раз.</p>' : '<p>Один верный ответ откроет путь дальше.</p>';
    if (solved && animate) revealTimer = setTimeout(() => { next.hidden=false; next.disabled=false; next.classList.add('reveal'); refreshPageArrows(); },950);
    refreshPageArrows();
  }
  answers.forEach(answer => answer.addEventListener('click', () => {
    if (flow.riddleSolved) return;
    flow.lastAnswer = answer.dataset.answer;
    flow.riddleVisited = true;
    flow.riddleSolved = flow.lastAnswer === 'green';
    saveFlow();
    paintRiddle(flow.riddleSolved);
    if (!flow.riddleSolved) { void answer.offsetWidth; answer.classList.add('shake'); }
    refreshMenu();
  }));
  byId('riddle-continue').addEventListener('click', () => { if (flow.riddleSolved && !byId('riddle-continue').disabled) go(flow.accepted ? 'crossroads' : 'next'); });
  byId('edit-hero').addEventListener('click', () => go('map'));
  byId('commitment-ready').addEventListener('click', () => { if (!flow.riddleSolved) return; flow.accepted=true; saveFlow(); go('crossroads'); });
  function paintPaths() {
    const locked = !!flow.path;
    branchStatsToggle.hidden = !locked;
    if (!locked) { closeBranchStatistics(); byId('branch-stats-rows').hidden = true; validPaths.forEach(path => { byId('percentage-'+path).textContent = ''; byId('bar-'+path).style.width = '0%'; }); }
    document.querySelector('.path-choices').classList.toggle('is-locked',locked);
    byId('path-review-note').hidden = !locked;
    byId('path-continue').hidden = !locked;
    pathChoices.forEach(path => {
      path.classList.toggle('is-chosen',flow.path === path.dataset.path);
      path.setAttribute('aria-disabled',String(locked));
      path.tabIndex = locked ? -1 : 0;
    });
  }
  pathChoices.forEach(path => path.addEventListener('click', event => {
    event.preventDefault();
    if (!flow.riddleSolved || !flow.accepted || flow.path || !validPaths.includes(path.dataset.path)) return;
    flow.path = path.dataset.path;
    saveFlow();
    if (completedChapters < 1) setReadingProgress(1);
    paintPaths();
    refreshPageArrows();
    refreshMenu();
    // Record the choice for all readers, including those who do not open results.
    void syncBranchStatistics(false,false);
    branchStatsToggle.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }));
  byId('path-continue').addEventListener('click', () => { if (flow.path) go('ending'); });
  const mapRoute = byId('map-route');
  const mapTraveler = byId('map-traveler');
  const mapTravelled = byId('map-travelled');
  const chapterDistances = [0];
  document.querySelectorAll('.map-segment').forEach(segment => chapterDistances.push(chapterDistances[chapterDistances.length-1]+segment.getTotalLength()));
  const totalDistance = mapRoute.getTotalLength();
  function positionMapHero(distance) {
    const point = mapRoute.getPointAtLength(distance);
    mapTraveler.style.left = (point.x/360*100)+'%';
    mapTraveler.style.top = (point.y/720*100)+'%';
  }
  function moveMapHero(target,animate) {
    cancelAnimationFrame(mapAnimation);
    if (mapDistance === null || !animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { mapDistance=target; positionMapHero(target); mapTraveler.classList.remove('is-walking'); return; }
    const start = mapDistance;
    const at = performance.now();
    mapTraveler.classList.add('is-walking');
    function step(now) {
      const fraction = Math.min(1,(now-at)/800);
      mapDistance = start+(target-start)*(1-Math.pow(1-fraction,3));
      positionMapHero(mapDistance);
      if (fraction < 1) mapAnimation=requestAnimationFrame(step);
      else mapTraveler.classList.remove('is-walking');
    }
    mapAnimation=requestAnimationFrame(step);
  }
  function renderMap(animate=false) {
    const chapter = Math.min(completedChapters+1,9);
    byId('map-reader-name').textContent = profile.name || 'Твой герой';
    byId('map-current-title').textContent = completedChapters === 9 ? 'Все 9 глав пройдены' : 'Глава '+chapter+' из 9';
    byId('reading-count').textContent = completedChapters+' из 9';
    byId('reading-progress-bar').setAttribute('aria-valuenow',String(completedChapters));
    document.querySelectorAll('.reading-progress-bar span').forEach((part,index) => part.classList.toggle('is-read',index<completedChapters));
    mapNodes.forEach((node,index) => {
      const isRead = index<completedChapters;
      const isCurrent = index+1 === chapter && completedChapters<9;
      node.classList.toggle('is-read',isRead);
      node.classList.toggle('is-current',isCurrent);
      node.setAttribute('aria-label','Глава '+(index+1)+', '+(isRead ? 'пройдена' : isCurrent ? 'ты здесь' : 'впереди'));
      if (isCurrent) node.setAttribute('aria-current','step'); else node.removeAttribute('aria-current');
    });
    document.querySelectorAll('.map-heat').forEach((heat,index) => { heat.classList.toggle('is-read',index<completedChapters); heat.classList.toggle('is-current',index+1===chapter && completedChapters<9); });
    mapTraveler.dataset.avatar = profile.avatar || 'cloak';
    mapTraveler.classList.toggle('no-avatar',!validAvatars.includes(profile.avatar));
    const target = chapterDistances[chapter-1];
    mapTravelled.style.strokeDasharray = totalDistance+' '+totalDistance;
    mapTravelled.style.strokeDashoffset = String(totalDistance-target);
    mapTravelled.classList.add('map-travelled');
    moveMapHero(target,animate);
    const mapButton = byId('map-continue');
    mapButton.disabled = completedChapters===9 && hasHero();
    mapButton.firstChild.textContent = !hasHero() ? 'Выбрать героя' : completedChapters===9 ? 'Путь пройден' : chapter===1 ? (flow.riddleSolved ? 'Вернуться к главе 1' : 'Открыть главу 1') : 'Глава '+chapter+' — скоро';
    byId('map-completion-note').textContent = completedChapters===9 ? 'Все девять точек позади. Ты прошёл этот путь до конца.' : '';
  }
  function setReadingProgress(completed) {
    completedChapters=Math.max(0,Math.min(9,completed));
    write(keys.progress,{completed:completedChapters});
    if (currentRoute==='map') renderMap(true);
  }
  function openChapter(chapter) {
    if (!hasHero()) { profileReturnRoute='map'; go('hero'); return; }
    go(chapter === 1 ? 'journey' : 'chapter');
  }
  mapNodes.forEach((node,index) => {
    node.addEventListener('click', () => openChapter(index+1));
    node.addEventListener('keydown',event => {
      let next=index;
      if (event.key==='ArrowRight' || event.key==='ArrowUp') next=Math.min(8,index+1);
      else if (event.key==='ArrowLeft' || event.key==='ArrowDown') next=Math.max(0,index-1);
      else return;
      event.preventDefault(); mapNodes[next].focus();
    });
  });
  byId('map-continue').addEventListener('click', () => openChapter(Math.min(completedChapters+1,9)));
  // Shared demo release date; update when the next chapter is scheduled.
  const releaseAt=1799010793000;
  const dayForms={one:'день',few:'дня',many:'дней',other:'дня'};
  const dayRules=new Intl.PluralRules('ru');
  function updateCountdown() {
    const seconds=Math.max(0,Math.floor((releaseAt-Date.now())/1000));
    const days=Math.floor(seconds/86400);
    const hours=Math.floor(seconds%86400/3600);
    const minutes=Math.floor(seconds%3600/60);
    const rest=seconds%60;
    byId('release-days').textContent=days+' '+dayForms[dayRules.select(days)];
    byId('release-clock').textContent=[hours,minutes,rest].map(value=>String(value).padStart(2,'0')).join(':');
  }
  updateCountdown();
  setInterval(updateCountdown,1000);
  function showScreen() {
    closeMenu();
    closeBranchStatistics();
    let route=location.hash.slice(1) || 'home';
    const redirect=next=>{ history.replaceState(null,'','#'+next); route=next; };
    if (!['home','hero','profile','map','journey','next','crossroads','ending','chapter'].includes(route)) redirect('home');
    if (!hasHero() && !['home','hero','profile','map'].includes(route)) redirect('hero');
    if (hasHero() && ['next','crossroads','ending'].includes(route) && !flow.riddleSolved) redirect('journey');
    if (hasHero() && ['crossroads','ending'].includes(route) && !flow.accepted) redirect('next');
    if (route==='next' && flow.accepted) redirect('crossroads');
    if (route==='ending' && !flow.path) redirect('crossroads');
    currentRoute=route;
    const onHome=route==='home';
    document.body.classList.toggle('bookstore-mode',onHome);
    byId('bookstore-home').hidden=!onHome;
    byId('story-app').hidden=onHome;
    document.querySelector('.page-arrows').hidden=onHome;
    byId('reset-app').hidden=onHome;
    document.querySelector('meta[name="theme-color"]').content=onHome?'#ffffff':'#f2d5a5';
    byId('open-story').href=hasHero()?'#map':'#hero';
    const views=[
      {element:byId('bookstore-home'),routes:['home'],title:'Главная',heading:'storefront-title'},
      {element:byId('create-screen'),routes:['hero','profile'],title:'Твой герой',heading:'create-title'},
      {element:byId('reading-map-screen'),routes:['map'],title:'Карта путешествия',heading:'map-title'},
      {element:byId('journey-screen'),routes:['journey'],title:'Загадка кристалла',heading:'journey-title'},
      {element:byId('next-screen'),routes:['next'],title:'До конца пути',heading:'next-title'},
      {element:byId('crossroads-screen'),routes:['crossroads'],title:'На перепутье',heading:'crossroads-title'},
      {element:byId('ending-screen'),routes:['ending','chapter'],title:'Продолжение следует',heading:'ending-title'}
    ];
    const active=views.find(view=>view.routes.includes(route));
    views.forEach(view=>{ view.element.hidden=view!==active; });
    if (['hero','profile'].includes(route)) populateForm();
    if (route==='journey') { flow.riddleVisited=true; saveFlow(); paintRiddle(); }
    if (route==='crossroads') { paintPaths(); if (flow.path) void syncBranchStatistics(false,false); }
    if (route==='map') renderMap();
    refreshMenu();
    refreshPageArrows();
    document.title=active.title+(onHome?' · Буквоед':' · Звёздный дракон');
    byId(active.heading).focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'auto'});
  }
  byId('reset-app').addEventListener('click', () => {
    closeMenu();
    clearTimeout(revealTimer);
    cancelAnimationFrame(mapAnimation);
    for (const key of [keys.profile,keys.progress,keys.flow]) { try { localStorage.removeItem(key); } catch (_) {} }
    profile={avatar:'',name:'',complete:false};
    flow={riddleVisited:false,riddleSolved:false,accepted:false,path:'',lastAnswer:''};
    completedChapters=0; mapDistance=null; currentAvatar=0; profileReturnRoute='map';
    paintRiddle(); paintPaths();
    history.replaceState(null,'','#hero');
    showScreen();
    byId('global-status').textContent='Форма сброшена. Можно начать путь заново.';
  });
  window.addEventListener('hashchange',showScreen);
  // Only the reader adventure is interactive on this reproduction of the host app.
  const shopBulbs=byId('shop-bulbs');
  const bulbColors=['#3947b0','#d68542','#b82b43','#3432ab','#a89124','#16945b','#433180','#d89a40','#724095','#d9af32','#cb304d','#239980','#3445a4','#d5823a'];
  bulbColors.forEach((color,index)=>{
    const bulb=document.createElementNS('http://www.w3.org/2000/svg','path');
    const x=10+index*32;
    const y=8+Math.sin(index*.78)*4;
    bulb.setAttribute('d','M0 0C-7-2-9 5-6 7c2 2 5 0 4-2 4 5 3 8-1 10C7 15 8 3 0 0Z');
    bulb.setAttribute('transform',`translate(${x} ${y}) rotate(${index%2?'-28':'20'})`);
    bulb.setAttribute('fill',color);
    shopBulbs.appendChild(bulb);
  });
  if ('IntersectionObserver' in window) {
    const shopObserver=new IntersectionObserver(entries=>byId('shop-search-wrap').classList.toggle('is-stuck',!entries[0].isIntersecting),{threshold:0});
    shopObserver.observe(document.querySelector('.shop-hero'));
  }
  showScreen();
})();
