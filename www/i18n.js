'use strict';
const I18N = {
  en: {
    app: 'Naal Plan', home: 'Home', money: 'Money', tasks: 'Tasks', health: 'Health', ai: 'AI',
    gMorning: 'Good morning', gAfternoon: 'Good afternoon', gEvening: 'Good evening', gNight: 'Good night',
    water: 'Water', spentToday: 'Spent today', openTasks: 'Open tasks', mood: 'Mood', sleep: 'Sleep (hours)', weight: 'Weight (kg)',
    habits: 'Habits', addHabit: 'Add a habit', add: 'Add', save: 'Save', cancel: 'Cancel', del: 'Delete', confirmDel: 'Delete this?',
    amount: 'Amount (₹)', note: 'Note', category: 'Category', thisMonth: 'This month', budget: 'Monthly budget', left: 'left', over: 'over budget',
    byCategory: 'By category', recent: 'Recent', noData: 'Nothing yet', addExpense: 'Add expense',
    c_food: 'Food', c_travel: 'Travel', c_shopping: 'Shopping', c_bills: 'Bills', c_medical: 'Medical', c_fun: 'Fun', c_family: 'Family', c_emi: 'EMI', c_other: 'Other',
    newTask: 'New task', taskTitle: 'What needs doing?', priority: 'Priority', pHigh: 'High', pMed: 'Medium', pLow: 'Low', due: 'Due date', project: 'Project',
    fToday: 'Today', fUpcoming: 'Upcoming', fDone: 'Done', fAll: 'All',
    waterToday: 'Water today', custom: 'Custom ml', moodWeek: 'Mood · last 7 days', streak: 'day streak', days: 'days',
    settings: 'Settings', name: 'Your name', language: 'Language', wake: 'Wake-up time', bed: 'Bedtime', waterGoal: 'Water goal (litres)',
    appLock: 'App lock (PIN)', setPin: 'Set PIN', removePin: 'Remove PIN', pinHint: '4–6 digits', enterPin: 'Enter PIN', wrongPin: 'Wrong PIN',
    export: 'Export data', import: 'Import data', aiNames: 'AI mode names', paName: 'PA name', friendName: 'Friend name', saved: 'Saved ✓', importOk: 'Data imported', importBad: 'Invalid file',
    welcome: 'Welcome to Naal Plan', welcomeSub: 'Plan your day, money and health in one place. A few quick questions:', start: 'Get started',
    soon: 'Your AI companion is coming soon', soonSub: 'In the next phase you will chat here with {pa} (your PA) and {friend} (your friend): plan your day, log expenses by chatting, and build your budget by answering a few questions.',
    msgThirsty: "Let's start with a glass of water!", msgGoing: 'Going well! {n} ml to go.', msgDone: 'Water goal reached! 🎉',
    mlLeft: 'ml', drank: 'Drank', currencyNote: 'All amounts are in Indian rupees (₹).', dataNote: 'Your data is stored on this device.',
    cloud: 'Cloud sync', cloudOff: 'Cloud sync is not configured (see docs/SUPABASE_SETUP.md).', email: 'Email', password: 'Password (8+ characters)', signIn: 'Sign in', signUp: 'Create account', signOut: 'Sign out',
    cloudSync: 'Sync now', cloudAuto: 'Auto-sync', cloudLast: 'Last sync', cloudNever: 'never', cloudBusy: 'Working…', cloudRestore: 'Restore from cloud', cloudHide: 'Hide',
    cloudNote: 'Your data is kept in your own private cloud space that only you can read.',
    e_reauth: 'Session expired. Please sign in again.', e_offline: 'You are offline. Will sync later.', e_fail: 'Something went wrong. Try again.', e_creds: 'Wrong email or password.',
    e_confirm: 'Account created. Check your email to confirm it, then sign in.', e_weak: 'Enter a valid email and a password with 8+ characters.', e_exists: 'This email already has an account. Tap Sign in.',
  },
  ta: {
    app: 'நாள் பிளான்', home: 'முகப்பு', money: 'செலவு', tasks: 'பணிகள்', health: 'உடல்நலம்', ai: 'AI',
    gMorning: 'காலை வணக்கம்', gAfternoon: 'மதிய வணக்கம்', gEvening: 'மாலை வணக்கம்', gNight: 'இரவு வணக்கம்',
    water: 'தண்ணீர்', spentToday: 'இன்றைய செலவு', openTasks: 'நிலுவை பணிகள்', mood: 'மனநிலை', sleep: 'தூக்கம் (மணி)', weight: 'எடை (கிலோ)',
    habits: 'பழக்கங்கள்', addHabit: 'புதிய பழக்கம்', add: 'சேர்', save: 'சேமி', cancel: 'ரத்து', del: 'நீக்கு', confirmDel: 'இதை நீக்கவா?',
    amount: 'தொகை (₹)', note: 'குறிப்பு', category: 'வகை', thisMonth: 'இந்த மாதம்', budget: 'மாத பட்ஜெட்', left: 'மீதம்', over: 'பட்ஜெட்டை மீறியது',
    byCategory: 'வகை வாரியாக', recent: 'சமீபத்தியவை', noData: 'இன்னும் எதுவும் இல்லை', addExpense: 'செலவு சேர்',
    c_food: 'உணவு', c_travel: 'பயணம்', c_shopping: 'வாங்குதல்', c_bills: 'பில்கள்', c_medical: 'மருத்துவம்', c_fun: 'பொழுதுபோக்கு', c_family: 'குடும்பம்', c_emi: 'EMI', c_other: 'மற்றவை',
    newTask: 'புதிய பணி', taskTitle: 'என்ன செய்ய வேண்டும்?', priority: 'முக்கியத்துவம்', pHigh: 'அதிகம்', pMed: 'நடுத்தரம்', pLow: 'குறைவு', due: 'முடிவு நாள்', project: 'திட்டம்',
    fToday: 'இன்று', fUpcoming: 'வரவிருப்பவை', fDone: 'முடிந்தவை', fAll: 'அனைத்தும்',
    waterToday: 'இன்றைய தண்ணீர்', custom: 'வேறு அளவு (ml)', moodWeek: 'மனநிலை · கடந்த 7 நாட்கள்', streak: 'நாள் தொடர்', days: 'நாட்கள்',
    settings: 'அமைப்புகள்', name: 'உங்கள் பெயர்', language: 'மொழி', wake: 'எழுந்திருக்கும் நேரம்', bed: 'தூங்கும் நேரம்', waterGoal: 'தண்ணீர் இலக்கு (லிட்டர்)',
    appLock: 'ஆப் பூட்டு (PIN)', setPin: 'PIN அமை', removePin: 'PIN நீக்கு', pinHint: '4–6 இலக்கங்கள்', enterPin: 'PIN உள்ளிடவும்', wrongPin: 'தவறான PIN',
    export: 'தரவை ஏற்றுமதி செய்', import: 'தரவை இறக்குமதி செய்', aiNames: 'AI பெயர்கள்', paName: 'PA பெயர்', friendName: 'நண்பர் பெயர்', saved: 'சேமிக்கப்பட்டது ✓', importOk: 'தரவு இறக்குமதி ஆனது', importBad: 'தவறான கோப்பு',
    welcome: 'நாள் பிளானுக்கு வரவேற்கிறோம்', welcomeSub: 'உங்கள் நாள், பணம், உடல்நலம் எல்லாம் ஒரே இடத்தில். சில கேள்விகள்:', start: 'தொடங்கு',
    soon: 'உங்கள் AI துணை விரைவில் வருகிறது', soonSub: 'அடுத்த கட்டத்தில் இங்கே {pa} (உங்கள் PA) மற்றும் {friend} (உங்கள் நண்பர்) உடன் பேசலாம்: நாளைத் திட்டமிடலாம், பேசியே செலவைப் பதியலாம், சில கேள்விகளுக்கு பதிலளித்து பட்ஜெட் உருவாக்கலாம்.',
    msgThirsty: 'ஒரு கிளாஸ் தண்ணீருடன் தொடங்கலாமா?', msgGoing: 'நல்லா போகுது! இன்னும் {n} ml.', msgDone: 'தண்ணீர் இலக்கை அடைந்துவிட்டீர்கள்! 🎉',
    mlLeft: 'ml', drank: 'குடித்தது', currencyNote: 'எல்லா தொகைகளும் இந்திய ரூபாயில் (₹).', dataNote: 'உங்கள் தரவு இந்த சாதனத்தில் சேமிக்கப்படுகிறது.',
    cloud: 'கிளவுட் ஒத்திசைவு', cloudOff: 'கிளவுட் ஒத்திசைவு அமைக்கப்படவில்லை (docs/SUPABASE_SETUP.md பார்க்கவும்).', email: 'மின்னஞ்சல்', password: 'கடவுச்சொல் (8+ எழுத்துகள்)', signIn: 'உள்நுழை', signUp: 'கணக்கு உருவாக்கு', signOut: 'வெளியேறு',
    cloudSync: 'இப்போது ஒத்திசை', cloudAuto: 'தானாக ஒத்திசை', cloudLast: 'கடைசி ஒத்திசைவு', cloudNever: 'இல்லை', cloudBusy: 'செயல்படுகிறது…', cloudRestore: 'கிளவுடிலிருந்து மீட்டெடு', cloudHide: 'மறை',
    cloudNote: 'உங்கள் தரவு, நீங்கள் மட்டுமே படிக்கக்கூடிய தனிப்பட்ட கிளவுட் இடத்தில் சேமிக்கப்படும்.',
    e_reauth: 'அமர்வு முடிந்துவிட்டது. மீண்டும் உள்நுழையவும்.', e_offline: 'இணையம் இல்லை. பின்னர் ஒத்திசைக்கப்படும்.', e_fail: 'ஏதோ தவறு நடந்தது. மீண்டும் முயலவும்.', e_creds: 'மின்னஞ்சல் அல்லது கடவுச்சொல் தவறு.',
    e_confirm: 'கணக்கு உருவாக்கப்பட்டது. மின்னஞ்சலில் உறுதிசெய்து, பின்னர் உள்நுழையவும்.', e_weak: 'சரியான மின்னஞ்சலும் 8+ எழுத்துக் கடவுச்சொல்லும் உள்ளிடவும்.', e_exists: 'இந்த மின்னஞ்சலுக்கு ஏற்கனவே கணக்கு உள்ளது. உள்நுழை அழுத்தவும்.',
  },
};
let LANG = 'en';
function t(k, vars) {
  let s = (I18N[LANG] && I18N[LANG][k]) || I18N.en[k] || k;
  if (vars) for (const v in vars) s = s.replace('{' + v + '}', vars[v]);
  return s;
}
