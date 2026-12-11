'use strict';
// Interface strings in English and Russian.
const STRINGS = {
  en: {
    title_press: 'PRESS START',
    menu_start: 'NEW GAME',
    menu_continue: 'CONTINUE: STAGE {0}',
    menu_lang: 'LANGUAGE: ENGLISH',
    menu_sound: 'SOUND: {0}',
    menu_controls: 'CONTROLS',
    menu_fullscreen: 'FULLSCREEN',
    on: 'ON', off: 'OFF',
    hero: 'HERO',
    hp: 'HP', power: 'PWR',
    level: 'LEVEL {0}',
    score: 'SCORE: {0}',
    hiscore: 'HI-SCORE: {0}',
    stage: 'STAGE {0}',
    stage1: 'THE DUNGEON',
    stage2: 'FROZEN CRYPT',
    stage3: 'INFERNO GATE',
    go: 'GO!',
    boss_encounter: 'BOSS ENCOUNTER',
    boss: 'BOSS: {0}',
    boss_arachna: 'BROODMOTHER',
    boss_wyrm: 'FROST WYRM',
    boss_hydra: 'LAVA HYDRA',
    boss_demon: 'DARK OVERLORD',
    atk_up: 'ATK UP!',
    hp_up: 'HP +{0}',
    power_ready: 'POWER READY!',
    power_on: 'PURPLE SUIT!',
    combo: '{0} HITS',
    paused: 'PAUSED',
    resume: 'RESUME',
    quit: 'QUIT TO TITLE',
    stage_clear: 'STAGE CLEAR!',
    bonus_hp: 'HEALTH BONUS',
    bonus_time: 'TIME BONUS',
    total: 'TOTAL',
    gameover: 'GAME OVER',
    retry: 'RETRY STAGE',
    victory: 'VICTORY!',
    all_cleared: 'ALL STAGES CLEARED',
    final_score: 'FINAL SCORE',
    new_record: 'NEW HI-SCORE!',
    press_any: 'PRESS ATTACK TO CONTINUE',
    tap_any: 'TAP TO CONTINUE',
    loading: 'LOADING',
    lives: 'x{0}',
    controls_title: 'CONTROLS',
    c_move: 'MOVE', c_attack: 'ATTACK', c_jump: 'JUMP', c_special: 'POWER', c_pause: 'PAUSE',
    c_keys_move: 'ARROWS / WASD',
    c_keys_attack: 'J / Z',
    c_keys_jump: 'K / X / SPACE',
    c_keys_special: 'L / C',
    c_keys_pause: 'ESC / P',
    c_pad: 'GAMEPAD: STICK, X=ATK, A=JUMP, Y=POWER',
    c_touch: 'TOUCH: LEFT STICK + BUTTONS',
    c_tips: 'HIT ENEMIES TO CHARGE PWR. FULL PWR = PURPLE SUIT. BREAK CHESTS!',
    back: 'BACK',
    rotate: 'Rotate your device',
    btn_atk: 'ATK', btn_jump: 'JUMP', btn_pwr: 'PWR',
  },
  ru: {
    title_press: 'НАЖМИТЕ СТАРТ',
    menu_start: 'НОВАЯ ИГРА',
    menu_continue: 'ПРОДОЛЖИТЬ: УРОВЕНЬ {0}',
    menu_lang: 'ЯЗЫК: РУССКИЙ',
    menu_sound: 'ЗВУК: {0}',
    menu_controls: 'УПРАВЛЕНИЕ',
    menu_fullscreen: 'ПОЛНЫЙ ЭКРАН',
    on: 'ВКЛ', off: 'ВЫКЛ',
    hero: 'ГЕРОЙ',
    hp: 'ЖИЗНЬ', power: 'СИЛА',
    level: 'УРОВЕНЬ {0}',
    score: 'ОЧКИ: {0}',
    hiscore: 'РЕКОРД: {0}',
    stage: 'УРОВЕНЬ {0}',
    stage1: 'ПОДЗЕМЕЛЬЕ',
    stage2: 'ЛЕДЯНОЙ СКЛЕП',
    stage3: 'ВРАТА ИНФЕРНО',
    go: 'ВПЕРЁД!',
    boss_encounter: 'БИТВА С БОССОМ',
    boss: 'БОСС: {0}',
    boss_arachna: 'МАТЬ ВЫВОДКА',
    boss_wyrm: 'ЛЕДЯНОЙ ЗМЕЙ',
    boss_hydra: 'ЛАВОВАЯ ГИДРА',
    boss_demon: 'ТЁМНЫЙ ВЛАДЫКА',
    atk_up: 'АТАКА+!',
    hp_up: 'ЖИЗНЬ +{0}',
    power_ready: 'СИЛА ГОТОВА!',
    power_on: 'ФИОЛЕТОВЫЙ КОСТЮМ!',
    combo: '{0} УДАРОВ',
    paused: 'ПАУЗА',
    resume: 'ПРОДОЛЖИТЬ',
    quit: 'В ГЛАВНОЕ МЕНЮ',
    stage_clear: 'УРОВЕНЬ ПРОЙДЕН!',
    bonus_hp: 'БОНУС ЗДОРОВЬЯ',
    bonus_time: 'БОНУС ВРЕМЕНИ',
    total: 'ИТОГО',
    gameover: 'ИГРА ОКОНЧЕНА',
    retry: 'ЗАНОВО',
    victory: 'ПОБЕДА!',
    all_cleared: 'ВСЕ УРОВНИ ПРОЙДЕНЫ',
    final_score: 'ИТОГОВЫЙ СЧЁТ',
    new_record: 'НОВЫЙ РЕКОРД!',
    press_any: 'НАЖМИТЕ АТАКУ',
    tap_any: 'КОСНИТЕСЬ ЭКРАНА',
    loading: 'ЗАГРУЗКА',
    lives: 'x{0}',
    controls_title: 'УПРАВЛЕНИЕ',
    c_move: 'ХОДЬБА', c_attack: 'АТАКА', c_jump: 'ПРЫЖОК', c_special: 'СИЛА', c_pause: 'ПАУЗА',
    c_keys_move: 'СТРЕЛКИ / WASD',
    c_keys_attack: 'J / Z',
    c_keys_jump: 'K / X / ПРОБЕЛ',
    c_keys_special: 'L / C',
    c_keys_pause: 'ESC / P',
    c_pad: 'ГЕЙМПАД: СТИК, X=АТК, A=ПРЫЖОК, Y=СИЛА',
    c_touch: 'СЕНСОР: ДЖОЙСТИК СЛЕВА + КНОПКИ',
    c_tips: 'УДАРЫ КОПЯТ СИЛУ. ПОЛНАЯ СИЛА = ФИОЛЕТОВЫЙ КОСТЮМ. ЛОМАЙТЕ СУНДУКИ!',
    back: 'НАЗАД',
    rotate: 'Поверните устройство',
    btn_atk: 'АТК', btn_jump: 'ПРЫЖ', btn_pwr: 'СИЛА',
  },
};

const I18n = {
  lang: 'en',
  init() {
    let saved = null;
    try { saved = localStorage.getItem('ascent_lang'); } catch (e) { /* storage blocked */ }
    const nav = (navigator.language || 'en').toLowerCase();
    this.lang = saved || (/^(ru|uk|be|kk)/.test(nav) ? 'ru' : 'en');
    this.apply();
  },
  toggle() {
    this.lang = this.lang === 'en' ? 'ru' : 'en';
    try { localStorage.setItem('ascent_lang', this.lang); } catch (e) { /* ignore */ }
    this.apply();
  },
  apply() {
    document.documentElement.lang = this.lang;
    const r = document.getElementById('rotateText');
    if (r) r.textContent = T('rotate');
  },
};

function T(key, ...args) {
  let s = (STRINGS[I18n.lang] && STRINGS[I18n.lang][key]) || STRINGS.en[key] || key;
  args.forEach((a, i) => { s = s.replace('{' + i + '}', a); });
  return s;
}

I18n.init();
