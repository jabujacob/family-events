/* Family Events: shared calendar, RSVPs and task lists.
 * Runs in demo mode (data saved in this browser only) until Supabase details
 * are added to config.js. */
(() => {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const DEMO = !CFG.supabaseUrl || !CFG.supabaseAnonKey;
  const COLORS = ['#e07a5f', '#3d85c6', '#2f8f5b', '#8e6cc2', '#d4a017', '#c2557f', '#3a9fa3', '#7a6d64'];
  const STATUS = {
    going: { label: 'Going', emoji: '👍' },
    maybe: { label: 'Maybe', emoji: '🤔' },
    no: { label: "Can't go", emoji: '🙁' },
  };

  // ---------- Small helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => toISO(new Date());
  const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return toISO(d); };
  const fmtDate = (iso, o) => parse(iso).toLocaleDateString(undefined, o || { weekday: 'short', day: 'numeric', month: 'short' });
  const hhmm = (t) => (t ? t.slice(0, 5) : '');
  const fmtTime = (t) => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  };
  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const initials = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const clean = (s) => { const v = String(s ?? '').trim(); return v === '' ? null : v; };
  const mondayOf = (iso) => addDays(iso, -((parse(iso).getDay() + 6) % 7));
  // Who can see a task: everyone (shared_with empty/null = null), or only the creator, the person
  // it's assigned to and the people in shared_with. The database applies the same rule.
  const canSee = (t, email) => t.shared_with == null || t.created_by === email || t.assigned_to === email || t.shared_with.includes(email);

  // ---------- Groceries: aisles ----------
  // The aisle is guessed from the item's name. The longest matching word wins, so
  // "peanut butter" is pantry (not dairy). People can change it on the item.
  const AISLES = [
    ['produce', '🥦 Fruit & veg', 'apple,apricot,asparagus,avocado,avo,banana,basil,bean sprouts,beetroot,berries,blueberry,blueberries,broccoli,cabbage,capsicum,carrot,cauliflower,celery,cherry,cherries,chilli,coriander,corn,courgette,cucumber,eggplant,feijoa,fruit,garlic,ginger,grape,green beans,herbs,kale,kiwifruit,kumara,leek,lemon,lettuce,lime,mandarin,mango,mangoes,melon,mint,mushroom,nectarine,onion,orange,parsley,peach,pear,pineapple,plum,potato,pumpkin,radish,raspberry,raspberries,rocket,salad,silverbeet,spinach,spring onion,strawberry,strawberries,sweet potato,tomato,vegetable,veggies,watermelon,zucchini'],
    ['meat', '🥩 Meat & fish', 'bacon,beef,chicken,chorizo,fish,ham,lamb,meat,mince,mussels,pork,prawn,salami,salmon,sausage,seafood,snapper,steak,turkey,venison'],
    ['dairy', '🥛 Dairy & eggs', 'butter,cheddar,cheese,cream,cream cheese,custard,egg,feta,halloumi,margarine,milk,mozzarella,paneer,parmesan,sour cream,yoghurt,yogurt'],
    ['bakery', '🍞 Bakery', 'bagel,baguette,bread,bun,cake,croissant,crumpet,muffin,naan,pita,roll,roti,sourdough,tortilla,wraps'],
    ['pantry', '🥫 Pantry', 'almond,atta,baked beans,baking powder,baking soda,beans,biscuit,cashew,cereal,chickpea,chilli powder,chilli sauce,chips,chocolate,coconut cream,coconut milk,cooking oil,corn chips,cracker,curry leaves,curry paste,curry powder,dal,egg noodles,fish sauce,flour,garlic powder,ghee,honey,hummus,jam,ketchup,lentil,lollies,marmite,mayo,mayonnaise,muesli,mustard,noodles,nutella,nuts,oats,oil,olive oil,pasta,pasta sauce,peanut butter,peanut,pepper,popcorn,potato chips,rice,rice crackers,salad dressing,salt,sauce,soup,soy sauce,spaghetti,spices,stock,beef stock,chicken stock,sugar,syrup,tinned tomatoes,canned tomatoes,tomato paste,tomato sauce,tuna,vegemite,vinegar,weetbix,weet-bix,yeast'],
    ['frozen', '🧊 Frozen', 'fish fingers,frozen,ice,ice block,ice cream,ice-cream,icecream'],
    ['drinks', '🧃 Drinks', 'apple juice,beer,cider,coffee,coke,cordial,drink,ginger beer,juice,l&p,lemonade,orange juice,milo,soda water,soft drink,sparkling water,tea,tea bags,water,wine'],
    ['household', '🧻 Household', 'baking paper,batteries,battery,bin bag,bin liner,bleach,body wash,cat food,clingfilm,cling film,conditioner,deodorant,detergent,dishwasher tablets,dish soap,dishwashing liquid,dog food,floss,foil,glad wrap,hand wash,laundry powder,laundry liquid,light bulb,nappies,napkins,paper towel,pet food,razor,rubbish bag,shampoo,soap,sponge,sunscreen,tissues,toilet paper,toothbrush,toothpaste,washing powder,wipes'],
    ['other', '🛒 Everything else', ''],
  ];
  const AISLE_WORDS = AISLES.flatMap(([key, , words]) => words.split(',').filter(Boolean).map((w) => [w, key]))
    .sort((a, b) => b[0].length - a[0].length)
    .map(([w, key]) => [new RegExp(`(^|[^a-z])${w}(s|es)?($|[^a-z])`), key]);
  function guessAisle(title) {
    const t = title.toLowerCase();
    if (/(^|[^a-z])frozen($|[^a-z])/.test(t)) return 'frozen';
    const hit = AISLE_WORDS.find(([re]) => re.test(t));
    return hit ? hit[1] : 'other';
  }
  const aisleOf = (g) => (AISLES.some(([k]) => k === g.aisle) ? g.aisle : 'other');

  // ---------- Groceries: quantities ----------
  // Quantities are text ("2", "500 g", "1 dozen") so any unit works.
  const UNITS = 'kg|kgs|kilo|kilos|g|gm|gms|grams?|ml|l|lt|litres?|liters?|dozen|packs?|packets?|pkts?|bags?|box|boxes|bottles?|cans?|tins?|jars?|loaf|loaves|bunch|bunches|cartons?|trays?|tubs?|rolls?|slices?';
  const NUM = '\\d+(?:\\.\\d+)?';
  const QTY_FIRST = new RegExp(`^(${NUM})\\s*(${UNITS})\\s+(?:of\\s+)?(.+)$`, 'i');
  const QTY_LAST = new RegExp(`^(.+?)\\s+(${NUM})\\s*(${UNITS})$`, 'i');
  // "2 milk", "milk x2", "500g mince" -> { title, qty }. Anything else is left as typed.
  function parseItem(text) {
    const t = text.trim();
    let m;
    if ((m = t.match(QTY_FIRST))) return { title: m[3], qty: `${m[1]} ${m[2]}` };
    if ((m = t.match(QTY_LAST))) return { title: m[1], qty: `${m[2]} ${m[3]}` };
    if ((m = t.match(/^(\d{1,3})(?:\s*x)?\s+(?!minute|min\b)(.+)$/i))) return { title: m[2], qty: m[1] };
    if ((m = t.match(/^(.+?)\s+(?:x\s*)?(\d{1,3})$/i))) return { title: m[1], qty: m[2] };
    return { title: t, qty: null };
  }
  // The next amount up or down, or null if it can't change (already at the smallest, or not a number).
  // 500 g goes up in 100s; 2 litres goes up in ones.
  function stepQty(qty, dir) {
    const m = String(qty || '1').match(/^(\d+(?:\.\d+)?)(\s*[a-z].*)?$/i);
    if (!m) return null;
    const n = Number(m[1]), unit = m[2] || '';
    const at = dir > 0 ? n : n - 1;
    const step = !unit ? 1 : at >= 100 ? 100 : at >= 20 ? 10 : 1;
    const next = Math.round((n + dir * step) * 100) / 100;
    return next > 0 ? `${next}${unit}` : null;
  }

  let toastTimer;
  function toast(msg, isErr) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, isErr ? 4500 : 2200);
  }
  function fail(err) {
    console.error(err);
    toast(err && err.message ? `Something went wrong: ${err.message}` : 'Something went wrong. Please try again.', true);
  }

  // ---------- Demo store (this browser only) ----------
  function makeDemoStore() {
    const KEY = 'family-events-demo-v2';
    const ME = 'you@example.com';
    const seed = () => {
      const t = today();
      const sat = addDays(t, (6 - parse(t).getDay() + 7) % 7 || 7);
      const e1 = uid(), e2 = uid(), e3 = uid(), e4 = uid(), e5 = uid();
      const sun = addDays(sat, 1);
      const c1 = uid();
      return {
        members: [
          { email: ME, name: 'You', color: COLORS[0], is_admin: true },
          { email: 'aroha@example.com', name: 'Aroha', color: COLORS[1], is_admin: false },
          { email: 'sam@example.com', name: 'Sam', color: COLORS[2], is_admin: false },
          { email: 'nana@example.com', name: 'Nana', color: COLORS[3], is_admin: false },
        ],
        events: [
          { id: e1, title: 'Family BBQ', start_date: sat, end_date: null, start_time: '12:00', end_time: '16:00', location: "Nana's place", notes: 'Bring a plate and something to drink.', created_by: ME },
          { id: e2, title: "Nana's 80th birthday", start_date: addDays(t, 16), end_date: null, start_time: '18:30', end_time: null, location: 'The Boatshed Restaurant', notes: 'Surprise! Do not tell Nana.', created_by: 'aroha@example.com' },
          { id: e3, title: 'Beach bach weekend', start_date: addDays(t, 24), end_date: addDays(t, 26), start_time: null, end_time: null, location: 'Raglan', notes: '', created_by: 'sam@example.com' },
          { id: e4, title: 'Sunday family dinner', start_date: sun, end_date: null, start_time: '17:30', end_time: null, location: 'Home', notes: 'Everyone welcome. Let us know if you are coming so we cook enough!', created_by: ME, repeat: 'weekly', repeat_until: null },
          { id: e5, title: "Aroha's birthday", start_date: addDays(t, 40), end_date: null, start_time: null, end_time: null, location: null, notes: '', created_by: 'sam@example.com', repeat: 'yearly', repeat_until: null },
        ],
        rsvps: [
          { event_id: e1, on_date: sat, email: 'aroha@example.com', status: 'going', note: null },
          { event_id: e1, on_date: sat, email: 'sam@example.com', status: 'maybe', note: 'Might be late' },
          { event_id: e2, on_date: addDays(t, 16), email: 'aroha@example.com', status: 'going', note: null },
          { event_id: e3, on_date: addDays(t, 24), email: 'nana@example.com', status: 'no', note: null },
          { event_id: e4, on_date: sun, email: 'nana@example.com', status: 'going', note: 'Bringing dessert' },
        ],
        tasks: [
          { id: uid(), title: 'Buy sausages and bread', event_id: e1, assigned_to: ME, due_date: addDays(sat, -1), done: false, created_by: ME },
          { id: uid(), title: 'Make a salad', event_id: e1, assigned_to: 'aroha@example.com', due_date: null, done: false, created_by: ME },
          { id: uid(), title: 'Order the birthday cake', event_id: e2, assigned_to: 'aroha@example.com', due_date: addDays(t, 10), done: false, created_by: 'aroha@example.com' },
          { id: uid(), title: 'Book the bach', event_id: e3, assigned_to: 'sam@example.com', due_date: null, done: true, created_by: 'sam@example.com' },
          { id: uid(), title: 'Renew passports', event_id: null, assigned_to: null, due_date: addDays(t, 30), done: false, created_by: ME, shared_with: ['aroha@example.com'] },
          { id: uid(), title: 'Buy Christmas presents for the kids', event_id: null, assigned_to: ME, due_date: addDays(t, 20), done: false, created_by: ME, shared_with: [] },
          { id: uid(), title: 'Fix the garden gate', event_id: null, assigned_to: 'sam@example.com', due_date: null, done: false, created_by: 'aroha@example.com', shared_with: null },
          { id: uid(), title: "Aroha's surprise party plans", event_id: null, assigned_to: null, due_date: null, done: false, created_by: 'sam@example.com', shared_with: ['nana@example.com'] },
        ],
        chores: [
          { id: c1, title: 'Take out the bins', rotation: [ME, 'aroha@example.com', 'sam@example.com', 'nana@example.com'], start_week: mondayOf(t), notes: 'Bins go out Thursday night.', created_by: ME },
          { id: uid(), title: 'Wash the dishes', rotation: ['aroha@example.com', 'sam@example.com', ME], start_week: mondayOf(t), notes: '', created_by: ME },
          { id: uid(), title: 'Vacuum the lounge', rotation: ['sam@example.com', ME, 'aroha@example.com'], start_week: mondayOf(t), notes: '', created_by: 'aroha@example.com' },
        ],
        chore_done: [],
        groceries: [
          ['Milk', '2 litres', 'dairy', ME], ['Eggs', '1 dozen', 'dairy', 'aroha@example.com'], ['Bananas', null, 'produce', 'sam@example.com'],
          ['Broccoli', null, 'produce', ME], ['Sausages', '2 packs', 'meat', ME], ['Bread', null, 'bakery', 'nana@example.com'],
          ['Toilet paper', null, 'household', 'aroha@example.com'], ['Rice', '5 kg', 'pantry', ME, true],
        ].map(([title, qty, aisle, by, got]) => ({ id: uid(), title, qty, aisle, got: !!got, got_by: got ? ME : null, created_by: by })),
      };
    };
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || !db.members) db = seed();
    if (!db.chores) { const fresh = seed(); db.chores = fresh.chores; db.chore_done = []; }
    if (!db.groceries) db.groceries = seed().groceries;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private mode */ } };
    save();
    const copy = (x) => JSON.parse(JSON.stringify(x));
    const upsert = (list, row, key = 'id') => { const i = list.findIndex((r) => r[key] === row[key]); if (i >= 0) list[i] = { ...list[i], ...row }; else list.push(row); };

    return {
      demo: true,
      async init() {},
      email: () => ME,
      async signIn() {},
      async signOut() { db = seed(); save(); },
      async ensureMember() { return copy(db.members.find((m) => m.email === ME)); },
      async loadAll() { const d = copy(db); d.tasks = d.tasks.filter((x) => canSee(x, ME)); return d; },
      async saveEvent(ev) { const row = { ...ev, id: ev.id || uid() }; if (!ev.id) row.created_by = ME; upsert(db.events, row); save(); return copy(row); },
      async deleteEvent(id) { db.events = db.events.filter((e) => e.id !== id); db.rsvps = db.rsvps.filter((r) => r.event_id !== id); db.tasks = db.tasks.filter((t) => t.event_id !== id); save(); },
      async setRsvp(event_id, on_date, status, note) {
        const i = db.rsvps.findIndex((r) => r.event_id === event_id && r.email === ME && r.on_date === on_date);
        if (!status) { if (i >= 0) db.rsvps.splice(i, 1); } else if (i >= 0) { db.rsvps[i] = { ...db.rsvps[i], status, note }; } else db.rsvps.push({ event_id, on_date, email: ME, status, note });
        save();
      },
      async saveTask(t) { const row = { ...t, id: t.id || uid() }; if (!t.id) { row.created_by = ME; row.done = !!t.done; } upsert(db.tasks, row); save(); return copy(row); },
      async deleteTask(id) { db.tasks = db.tasks.filter((t) => t.id !== id); save(); },
      async saveChore(c) { db.chores = db.chores || []; const row = { ...c, id: c.id || uid() }; if (!c.id) row.created_by = ME; upsert(db.chores, row); save(); },
      async deleteChore(id) { db.chores = db.chores.filter((c) => c.id !== id); db.chore_done = db.chore_done.filter((d) => d.chore_id !== id); save(); },
      async setChoreDone(chore_id, week, done) {
        db.chore_done = (db.chore_done || []).filter((d) => !(d.chore_id === chore_id && d.week === week));
        if (done) db.chore_done.push({ chore_id, week, done_by: ME });
        save();
      },
      async addGroceries(rows) { rows.forEach((g) => db.groceries.push({ got: false, got_by: null, ...g, id: uid(), created_by: ME })); save(); },
      async updateGrocery(id, patch) { const g = db.groceries.find((x) => x.id === id); if (g) Object.assign(g, patch); save(); },
      async deleteGroceries(ids, onlyGot) { db.groceries = db.groceries.filter((g) => !ids.includes(g.id) || (onlyGot && !g.got)); save(); },
      async addMember(m) {
        if (db.members.some((x) => x.email === m.email)) throw new Error('That email is already on the family list.');
        db.members.push({ ...m, is_admin: false }); save();
      },
      async updateMember(email, patch) { upsert(db.members, { email, ...patch }, 'email'); save(); },
      async removeMember(email) {
        db.members = db.members.filter((m) => m.email !== email);
        db.rsvps = db.rsvps.filter((r) => r.email !== email);
        db.tasks.forEach((t) => { if (t.assigned_to === email) t.assigned_to = null; });
        save();
      },
    };
  }

  // ---------- Supabase store (shared with the family) ----------
  function makeSupabaseStore(onAuthChange) {
    const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    let session = null;
    const email = () => (session && session.user && session.user.email ? session.user.email.toLowerCase() : null);
    const ok = ({ data, error }) => { if (error) throw error; return data; };
    const EVENT_FIELDS = ['id', 'title', 'start_date', 'end_date', 'start_time', 'end_time', 'location', 'notes', 'repeat', 'repeat_until'];
    const TASK_FIELDS = ['id', 'title', 'event_id', 'assigned_to', 'due_date', 'done', 'shared_with'];
    const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

    return {
      demo: false,
      async init() {
        session = ok(await sb.auth.getSession()).session;
        sb.auth.onAuthStateChange((_evt, s) => {
          const before = email();
          session = s;
          if (email() !== before) onAuthChange();
        });
      },
      email,
      async signIn(addr) {
        ok(await sb.auth.signInWithOtp({ email: addr, options: { emailRedirectTo: location.origin + location.pathname } }));
      },
      async signOut() { await sb.auth.signOut(); session = null; },
      async ensureMember() {
        const find = async () => ok(await sb.from('members').select('*').eq('email', email()).maybeSingle());
        let me = await find();
        if (!me && ok(await sb.rpc('claim_admin'))) me = await find();
        return me;
      },
      async loadAll() {
        const [members, events, rsvps, tasks] = await Promise.all([
          sb.from('members').select('*').order('name'),
          sb.from('events').select('*').order('start_date'),
          sb.from('rsvps').select('*'),
          sb.from('tasks').select('*').order('created_at'),
        ].map((q) => q.then(ok)));
        // Chores were added later: if the database hasn't been updated yet, the rest of the app still works.
        let chores = [], chore_done = [], choresMissing = false;
        try {
          [chores, chore_done] = await Promise.all([sb.from('chores').select('*').order('title'), sb.from('chore_done').select('*')].map((q) => q.then(ok)));
        } catch (e) { choresMissing = true; }
        // Same for groceries. Only "table not found" counts as missing, so poor signal in the shop isn't mistaken for it.
        let groceries = [], groceriesMissing = false;
        const g = await sb.from('groceries').select('*').order('created_at');
        if (!g.error) groceries = g.data;
        else if (['PGRST205', '42P01'].includes(g.error.code)) groceriesMissing = true;
        else throw g.error;
        return { members, events, rsvps, tasks, chores, chore_done, choresMissing, groceries, groceriesMissing };
      },
      async saveEvent(ev) {
        const row = pick(ev, EVENT_FIELDS);
        if (!row.id) delete row.id;
        return ok(await sb.from('events').upsert(row).select().single());
      },
      async deleteEvent(id) { ok(await sb.from('events').delete().eq('id', id)); },
      async setRsvp(event_id, on_date, status, note) {
        if (!status) { ok(await sb.from('rsvps').delete().eq('event_id', event_id).eq('email', email()).eq('on_date', on_date)); return; }
        ok(await sb.from('rsvps').upsert({ event_id, on_date, email: email(), status, note: note || null, updated_at: new Date().toISOString() }));
      },
      async saveTask(t) {
        const row = pick(t, TASK_FIELDS);
        if (!row.id) delete row.id;
        return ok(await sb.from('tasks').upsert(row).select().single());
      },
      async deleteTask(id) { ok(await sb.from('tasks').delete().eq('id', id)); },
      async saveChore(c) {
        const row = { title: c.title, rotation: c.rotation, start_week: c.start_week, notes: c.notes };
        if (c.id) row.id = c.id;
        ok(await sb.from('chores').upsert(row));
      },
      async deleteChore(id) { ok(await sb.from('chores').delete().eq('id', id)); },
      async setChoreDone(chore_id, week, done) {
        if (done) ok(await sb.from('chore_done').upsert({ chore_id, week, done_by: email(), done_at: new Date().toISOString() }));
        else ok(await sb.from('chore_done').delete().eq('chore_id', chore_id).eq('week', week));
      },
      async addGroceries(rows) { ok(await sb.from('groceries').insert(rows)); },
      async updateGrocery(id, patch) { ok(await sb.from('groceries').update(patch).eq('id', id)); },
      // onlyGot: leave anything someone has just put back on the list.
      async deleteGroceries(ids, onlyGot) {
        const q = sb.from('groceries').delete().in('id', ids);
        ok(await (onlyGot ? q.eq('got', true) : q));
      },
      async addMember(m) {
        const { error } = await sb.from('members').insert({ email: m.email, name: m.name, color: m.color });
        if (error && error.code === '23505') throw new Error('That email is already on the family list.');
        if (error) throw error;
      },
      async updateMember(addr, patch) { ok(await sb.from('members').update(patch).eq('email', addr)); },
      async removeMember(addr) { ok(await sb.from('members').delete().eq('email', addr)); },
    };
  }

  // ---------- State ----------
  const state = {
    phase: 'loading', // loading | signin | sent | notmember | ready
    me: null,
    members: [], events: [], rsvps: [], tasks: [], chores: [], chore_done: [], choresMissing: false, groceries: [], groceriesMissing: false,
    week: null, // Monday of the week shown on the Chores tab
    month: today().slice(0, 8) + '01',
    selected: today(),
    taskFilter: 'todo',
    sentTo: '',
  };
  let store;

  const view = () => (location.hash.replace(/^#\/?/, '') || 'calendar').split('/')[0];
  const memberBy = (email) => state.members.find((m) => m.email === email);
  const eventBy = (id) => state.events.find((e) => e.id === id);
  const colorOf = (email) => (memberBy(email) || {}).color || COLORS[7];
  const nameOf = (email) => (memberBy(email) || {}).name || (email ? email.split('@')[0] : 'Someone');
  const avatar = (email, lg) => `<span class="avatar${lg ? ' lg' : ''}" style="background:${esc(colorOf(email))}" title="${esc(nameOf(email))}">${esc(initials(nameOf(email)))}</span>`;
  const sortEvents = (a, b) => a.start_date.localeCompare(b.start_date) || (a.start_time || '').localeCompare(b.start_time || '') || a.title.localeCompare(b.title);

  // ---- Repeating events ----
  // An event is stored once. Each date it happens on is an "occurrence": a copy of the
  // event with that date's start_date/end_date, plus `occ` (the date RSVPs are saved against).
  const REPEAT = { none: "Doesn't repeat", weekly: 'Every week', fortnightly: 'Every 2 weeks', monthly: 'Every month', yearly: 'Every year' };
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const spanOf = (e) => (e.end_date ? Math.max(0, daysBetween(e.start_date, e.end_date)) : 0);
  const repeats = (e) => !!e.repeat && e.repeat !== 'none';
  function isStart(e, iso) {
    if (iso < e.start_date) return false;
    if (!repeats(e)) return iso === e.start_date;
    if (e.repeat_until && iso > e.repeat_until) return false;
    const d = parse(iso), s = parse(e.start_date);
    switch (e.repeat) {
      case 'weekly': return daysBetween(e.start_date, iso) % 7 === 0;
      case 'fortnightly': return daysBetween(e.start_date, iso) % 14 === 0;
      case 'monthly': return d.getDate() === s.getDate();
      case 'yearly': return d.getDate() === s.getDate() && d.getMonth() === s.getMonth();
      default: return false;
    }
  }
  function occurrence(e, startIso) {
    const span = spanOf(e);
    return { ...e, start_date: startIso, end_date: span ? addDays(startIso, span) : null, occ: startIso };
  }
  function occurrenceOn(e, iso) {
    for (let k = 0, span = spanOf(e); k <= span; k++) { const s0 = addDays(iso, -k); if (isStart(e, s0)) return occurrence(e, s0); }
    return null;
  }
  // The occurrence happening on fromIso, or the next one after it.
  function nextOccurrence(e, fromIso) {
    const cur = occurrenceOn(e, fromIso);
    if (cur) return cur;
    if (!repeats(e)) return e.start_date > fromIso ? occurrence(e, e.start_date) : null;
    let d = fromIso > e.start_date ? fromIso : e.start_date;
    for (let i = 0; i < 800; i++) {
      if (e.repeat_until && d > e.repeat_until) return null;
      if (isStart(e, d)) return occurrence(e, d);
      d = addDays(d, 1);
    }
    return null;
  }
  const endOf = (e) => e.end_date || e.start_date;
  const eventsOn = (iso) => state.events.map((e) => occurrenceOn(e, iso)).filter(Boolean).sort(sortEvents);
  const rsvpDate = (r) => r.on_date || (eventBy(r.event_id) || {}).start_date;
  const rsvpsFor = (id, occ) => state.rsvps.filter((r) => r.event_id === id && rsvpDate(r) === occ);
  const myRsvp = (id, occ) => rsvpsFor(id, occ).find((r) => r.email === state.me.email);
  function repeatText(e) {
    if (!repeats(e)) return '';
    return REPEAT[e.repeat] + (e.repeat_until ? ` until ${fmtDate(e.repeat_until, { day: 'numeric', month: 'short', year: 'numeric' })}` : '');
  }

  // ---- Reminders: add to phone calendar (.ics) or Google Calendar ----
  const compact = (iso) => iso.replace(/-/g, '');
  const icsTime = (iso, t) => `${compact(iso)}T${hhmm(t).replace(':', '')}00`;
  function plusHour(t) { const [h, m] = hhmm(t).split(':').map(Number); return `${pad(Math.min(23, h + 1))}:${pad(h >= 23 ? 59 : m)}`; }
  function eventTimes(e) {
    // Returns [start, end] in calendar format. All-day events end the day after (calendar convention).
    if (!e.start_time) return { allDay: true, start: compact(e.start_date), end: compact(addDays(endOf(e), 1)) };
    return { allDay: false, start: icsTime(e.start_date, e.start_time), end: icsTime(endOf(e), e.end_time || plusHour(e.start_time)) };
  }
  function rrule(e) {
    if (!repeats(e)) return '';
    const freq = { weekly: 'FREQ=WEEKLY', fortnightly: 'FREQ=WEEKLY;INTERVAL=2', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' }[e.repeat];
    return 'RRULE:' + freq + (e.repeat_until ? `;UNTIL=${compact(e.repeat_until)}${e.start_time ? 'T235959' : ''}` : '');
  }
  const icsText = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function buildIcs(list) {
    const events = Array.isArray(list) ? list : [list];
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const url = location.origin + location.pathname;
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Family Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${icsText(CFG.familyName || 'Family Events')}`, ...events.flatMap((e) => veventLines(e, stamp, url)), 'END:VCALENDAR'];
    return lines.filter(Boolean).join('\r\n') + '\r\n';
  }
  function veventLines(e, stamp, url) {
    const t = eventTimes(e);
    return [
      'BEGIN:VEVENT',
      `UID:${e.id}@family-events`,
      `DTSTAMP:${stamp}`,
      t.allDay ? `DTSTART;VALUE=DATE:${t.start}` : `DTSTART:${t.start}`,
      t.allDay ? `DTEND;VALUE=DATE:${t.end}` : `DTEND:${t.end}`,
      rrule(e),
      `SUMMARY:${icsText(e.title)}`,
      e.location ? `LOCATION:${icsText(e.location)}` : '',
      `DESCRIPTION:${icsText([e.notes, `RSVP: ${url}`].filter(Boolean).join('\n\n'))}`,
      `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, t.allDay ? 'TRIGGER:-PT15H' : 'TRIGGER:-P1D', 'END:VALARM',
      t.allDay ? '' : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, 'TRIGGER:-PT2H', 'END:VALARM'].join('\r\n'),
      'END:VEVENT',
    ];
  }
  function downloadIcs(e, filename) {
    if (!e || (Array.isArray(e) && !e.length)) return;
    const blob = new Blob([buildIcs(e)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename || `${e.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'event'}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast('Open the downloaded file to add it to your calendar');
  }
  function googleCalendarUrl(e) {
    const t = eventTimes(e);
    const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${t.start}/${t.end}`, details: [e.notes, `RSVP: ${location.origin + location.pathname}`].filter(Boolean).join('\n\n') });
    if (e.location) q.set('location', e.location);
    if (repeats(e)) q.set('recur', rrule(e));
    try { q.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (err) { /* older browsers */ }
    return `https://calendar.google.com/calendar/render?${q.toString()}`;
  }

  // ---- In-app reminders: what's on today/tomorrow and my tasks due soon ----
  function remindersCard() {
    const t = today(), tm = addDays(t, 1);
    const evs = [...eventsOn(t).map((e) => ({ e, when: 'Today' })), ...eventsOn(tm).filter((e) => e.start_date === tm).map((e) => ({ e, when: 'Tomorrow' }))];
    const tasks = state.tasks.filter((x) => !x.done && x.due_date && x.due_date <= tm && (x.assigned_to === state.me.email || !x.assigned_to))
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    const wk = mondayOf(t);
    const chores = state.chores.filter((c) => choreWho(c, wk) === state.me.email && !choreDone(c.id, wk));
    if (!evs.length && !tasks.length && !chores.length) return '';
    const evRows = evs.map(({ e, when }) => {
      const mine = myRsvp(e.id, e.occ);
      return `<button class="rem" data-act="open-event" data-id="${esc(e.id)}" data-occ="${esc(e.occ)}">
        <span class="rem-when">${when}</span><span class="rem-what">${esc(e.title)}${e.start_time && e.start_date === (when === 'Today' ? t : tm) ? ` · ${esc(fmtTime(e.start_time))}` : ''}</span>
        ${mine ? `<span class="pill ${mine.status}">${esc(STATUS[mine.status].label)}</span>` : '<span class="pill warn">Reply</span>'}</button>`;
    }).join('');
    const taskRows = tasks.map((x) => `<button class="rem" data-act="edit-task" data-id="${esc(x.id)}">
        <span class="rem-when ${x.due_date < t ? 'overdue' : ''}">${x.due_date < t ? 'Overdue' : x.due_date === t ? 'Due today' : 'Due tomorrow'}</span><span class="rem-what">${esc(x.title)}</span></button>`).join('');
    const choreRows = chores.map((c) => `<a class="rem" href="#chores" style="color:inherit;text-decoration:none">
        <span class="rem-when">Your chore</span><span class="rem-what">${esc(c.title)} · this week</span></a>`).join('');
    return `<div class="reminders card"><div class="rem-head">🔔 Coming up</div>${evRows}${taskRows}${choreRows}</div>`;
  }

  function whenText(e) {
    const multi = e.end_date && e.end_date !== e.start_date;
    let s = fmtDate(e.start_date);
    if (multi) s += ` – ${fmtDate(e.end_date)}`;
    if (e.start_time) s += ` · ${fmtTime(e.start_time)}${e.end_time ? ` – ${fmtTime(e.end_time)}` : ''}`;
    else s += ' · All day';
    return s;
  }

  let grocerySaves = 0;
  const qtySaves = {};
  async function refresh() {
    if (state.phase !== 'ready') return;
    try {
      const data = await store.loadAll();
      if (grocerySaves) { delete data.groceries; } // a tick is still being saved, so keep what's on screen
      Object.assign(state, data);
      const me = memberBy(state.me.email);
      if (!me) { state.phase = 'notmember'; closeSheet(); }
      else state.me = me;
      render();
      if (openSheet.current && openSheet.current.live) openSheet.current.rerender();
    } catch (e) { fail(e); }
  }

  async function start() {
    state.phase = 'loading';
    render();
    try {
      if (!store.email()) { state.phase = 'signin'; render(); return; }
      const me = await store.ensureMember();
      if (!me) { state.phase = 'notmember'; render(); return; }
      state.me = me;
      state.phase = 'ready';
      await refresh();
    } catch (e) {
      fail(e);
      state.phase = 'signin';
      render();
    }
  }

  // ---------- Rendering ----------
  function render() {
    const v = view();
    const ready = state.phase === 'ready';
    $('#family-name').textContent = CFG.familyName || 'Family Events';
    document.title = `${CFG.familyName || 'Family'} · Events`;
    $('#tabs').hidden = !ready;
    $('#fab').hidden = !ready || v === 'family' || v === 'groceries'; // groceries has its own Add box, and + would cover the quantity buttons
    $('#fab').setAttribute('aria-label', v === 'tasks' ? 'Add a task' : v === 'chores' ? 'Add a chore' : 'Add an event');
    document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === v));
    $('#topbar-right').innerHTML = ready ? avatar(state.me.email) : '';
    $('#banner').innerHTML = store && store.demo && ready
      ? `<div class="banner"><span><b>Demo mode.</b> Sample data, saved only on this device.</span><button class="btn small" data-act="reset-demo">Reset demo</button></div>`
      : '';

    const el = $('#view');
    if (state.phase === 'loading') { el.innerHTML = '<p class="loading">Loading…</p>'; return; }
    if (state.phase === 'signin') { el.innerHTML = signInView(); return; }
    if (state.phase === 'sent') { el.innerHTML = sentView(); return; }
    if (state.phase === 'notmember') { el.innerHTML = notMemberView(); return; }
    el.innerHTML = ({ calendar: calendarView, upcoming: upcomingView, tasks: tasksView, chores: choresView, groceries: groceriesView, family: familyView }[v] || calendarView)();
  }

  function signInView() {
    return `<div class="signin">
      <img src="icon.svg" alt="" width="72" height="72">
      <h1>${esc(CFG.familyName || 'Family Events')}</h1>
      <p>Our shared calendar, RSVPs and to-do lists.</p>
      <form class="card" data-form="signin">
        <label class="field"><span>Your email</span><input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
        <button class="btn primary block" type="submit">Email me a sign-in link</button>
        <p style="font-size:.85rem;margin:10px 0 0">No password needed. We'll email you a link that signs you in.</p>
      </form>
    </div>`;
  }
  function sentView() {
    return `<div class="signin"><div class="card" style="text-align:center">
      <div style="font-size:2.5rem">📬</div>
      <h2>Check your email</h2>
      <p>We sent a sign-in link to <b>${esc(state.sentTo)}</b>. Open it on this device to sign in.</p>
      <button class="btn" data-act="back-signin">Use a different email</button>
    </div></div>`;
  }
  function notMemberView() {
    return `<div class="signin"><div class="card" style="text-align:center">
      <div style="font-size:2.5rem">🔒</div>
      <h2>Almost there</h2>
      <p>You're signed in as <b>${esc(store.email())}</b>, but this email isn't on the family list yet.</p>
      <p>Ask whoever set up the app to add you in the <b>Family</b> tab, then try again.</p>
      <div class="sheet-actions" style="justify-content:center">
        <button class="btn primary" data-act="retry">Try again</button>
        <button class="btn" data-act="signout">Sign out</button>
      </div>
    </div></div>`;
  }

  function calendarView() {
    const first = parse(state.month);
    const y = first.getFullYear(), m = first.getMonth();
    const startOffset = (first.getDay() + 6) % 7; // weeks start on Monday
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const gridStart = addDays(state.month, -startOffset);
    const t = today();
    const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    let grid = dows.map((d) => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < cells; i++) {
      const iso = addDays(gridStart, i);
      const d = parse(iso);
      const evs = eventsOn(iso);
      const cls = ['day', d.getMonth() !== m && 'other', iso === t && 'today', iso === state.selected && 'sel'].filter(Boolean).join(' ');
      const dots = evs.slice(0, 4).map((e) => `<span class="dot" style="background:${esc(colorOf(e.created_by))}"></span>`).join('');
      const chips = evs.slice(0, 3).map((e) => `<span class="chip" style="background:${esc(colorOf(e.created_by))}">${e.start_time && e.start_date === iso ? esc(fmtTime(e.start_time)) + ' ' : ''}${esc(e.title)}</span>`).join('')
        + (evs.length > 3 ? `<span class="more">+${evs.length - 3} more</span>` : '');
      const label = `${fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}${evs.length ? `, ${evs.length} event${evs.length > 1 ? 's' : ''}` : ''}`;
      grid += `<button class="${cls}" data-act="pick-day" data-date="${iso}" aria-label="${esc(label)}"><span class="n">${d.getDate()}</span><span class="dots">${dots}</span><span class="chips">${chips}</span></button>`;
    }
    const dayEvents = eventsOn(state.selected);
    const monthName = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    return `
      ${remindersCard()}
      <div class="cal-head">
        <h2>${esc(monthName)}</h2>
        <div class="cal-nav">
          <button class="btn small" data-act="today">Today</button>
          <button class="iconbtn" data-act="month" data-dir="-1" aria-label="Previous month">‹</button>
          <button class="iconbtn" data-act="month" data-dir="1" aria-label="Next month">›</button>
        </div>
      </div>
      <div class="cal">${grid}</div>
      <h3>${esc(fmtDate(state.selected, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>
      ${dayEvents.length ? `<div class="list">${dayEvents.map(eventCard).join('')}</div>`
        : `<div class="empty">Nothing planned.<br><button class="btn small" style="margin-top:10px" data-act="new-event" data-date="${state.selected}">Add an event</button></div>`}
    `;
  }

  function rsvpPills(e) {
    const rs = rsvpsFor(e.id, e.occ);
    const count = (s) => rs.filter((r) => r.status === s).length;
    const mine = myRsvp(e.id, e.occ);
    let out = mine ? `<span class="pill ${mine.status}">You: ${esc(STATUS[mine.status].label)}</span>` : '<span class="pill warn">Reply needed</span>';
    if (count('going')) out += `<span class="pill">${count('going')} going</span>`;
    if (count('maybe')) out += `<span class="pill">${count('maybe')} maybe</span>`;
    const open = state.tasks.filter((t) => t.event_id === e.id && !t.done).length;
    if (open) out += `<span class="pill">${open} task${open > 1 ? 's' : ''} to do</span>`;
    if (repeats(e)) out += `<span class="pill" title="${esc(repeatText(e))}">🔁 ${esc(REPEAT[e.repeat])}</span>`;
    return out;
  }

  function eventCard(e) {
    return `<button class="ev" data-act="open-event" data-id="${esc(e.id)}" data-occ="${esc(e.occ)}">
      <span class="bar" style="background:${esc(colorOf(e.created_by))}"></span>
      <span class="ev-body">
        <span class="ev-title">${esc(e.title)}</span><br>
        <span class="ev-meta">${esc(whenText(e))}${e.location ? ` · ${esc(e.location)}` : ''}</span>
        <span class="ev-foot">${rsvpPills(e)}</span>
      </span>
    </button>`;
  }

  function upcomingView() {
    const t = today();
    const list = state.events.map((e) => nextOccurrence(e, t)).filter(Boolean).sort(sortEvents);
    const needReply = list.filter((e) => !myRsvp(e.id, e.occ)).length;
    if (!list.length) return `<h2>Upcoming</h2><div class="empty"><span class="big">🎈</span>No upcoming events yet.<br><button class="btn primary small" style="margin-top:12px" data-act="new-event">Plan something</button></div>`;
    let lastMonth = '';
    const items = list.map((e) => {
      const mo = parse(e.start_date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      const head = mo !== lastMonth ? `<h3>${esc(mo)}</h3>` : '';
      lastMonth = mo;
      const d = parse(e.start_date);
      return `${head}<button class="ev" data-act="open-event" data-id="${esc(e.id)}" data-occ="${esc(e.occ)}">
        <span class="datebadge"><small>${esc(d.toLocaleDateString(undefined, { weekday: 'short' }))}</small><b>${d.getDate()}</b></span>
        <span class="ev-body">
          <span class="ev-title">${esc(e.title)}</span><br>
          <span class="ev-meta">${esc(whenText(e))}${e.location ? ` · ${esc(e.location)}` : ''}</span>
          <span class="ev-foot">${rsvpPills(e)}</span>
        </span>
      </button>`;
    }).join('');
    return `<div class="cal-head"><h2 style="margin:0">Upcoming</h2><button class="btn small" data-act="add-all-calendar">📅 Add all to my calendar</button></div>
      ${needReply ? `<div class="banner"><span>👋 ${needReply} event${needReply > 1 ? 's need' : ' needs'} your RSVP.</span></div>` : ''}
      <div class="list">${items}</div>`;
  }

  function visibilityText(t) {
    if (t.shared_with == null) return '👥 Everyone';
    const others = [...new Set([t.created_by, t.assigned_to, ...t.shared_with])].filter((e) => e && e !== state.me.email);
    if (!others.length) return '🔒 Only you';
    return '🔒 ' + (t.created_by === state.me.email ? 'You and ' : 'Shared with you and ') + others.map(nameOf).join(', ');
  }

  function taskRow(t, showEvent = true) {
    const ev = t.event_id && eventBy(t.event_id);
    const overdue = !t.done && t.due_date && t.due_date < today();
    return `<div class="task${t.done ? ' done' : ''}">
      <input type="checkbox" data-act="toggle-task" data-id="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Mark “${esc(t.title)}” as done">
      <div class="t-body" data-act="edit-task" data-id="${esc(t.id)}" role="button" tabindex="0">
        <div class="t-title">${esc(t.title)}</div>
        <div class="t-meta">
          ${t.assigned_to ? `<span style="display:inline-flex;align-items:center;gap:4px">${avatar(t.assigned_to)}${esc(nameOf(t.assigned_to))}</span>` : '<span>Anyone</span>'}
          ${t.due_date ? `<span class="${overdue ? 'overdue' : ''}">Due ${esc(fmtDate(t.due_date))}</span>` : ''}
          ${showEvent && ev ? `<span>📅 ${esc(ev.title)}</span>` : ''}
          ${t.shared_with != null ? `<span title="Not everyone can see this">${esc(visibilityText(t))}</span>` : ''}
        </div>
      </div>
    </div>`;
  }

  function tasksView() {
    const f = state.taskFilter;
    let list = state.tasks.filter((t) => (f === 'done' ? t.done : !t.done));
    if (f === 'mine') list = list.filter((t) => t.assigned_to === state.me.email || (t.created_by === state.me.email && t.shared_with != null && !t.assigned_to));
    list.sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.title.localeCompare(b.title));
    const seg = [['todo', 'To do'], ['mine', 'Mine'], ['done', 'Done']]
      .map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="task-filter" data-f="${k}">${l}</button>`).join('');
    const empty = { todo: 'All done! Nothing left to do.', mine: 'Nothing assigned to you, and no private tasks.', done: 'No finished tasks yet.' }[f];
    return `<h2>Tasks</h2>
      <form class="quickadd" data-form="quick-task">
        <input type="text" name="title" placeholder="Add a task…" maxlength="300" aria-label="New task">
        <button class="btn primary" type="submit">Add</button>
      </form>
      <div class="seg" role="tablist">${seg}</div>
      ${list.length ? `<div class="tasks">${list.map((t) => taskRow(t)).join('')}</div>` : `<div class="empty"><span class="big">✨</span>${empty}</div>`}`;
  }

  // ---------- Chores roster ----------
  // Each chore has a rotation (list of people). On the week starting start_week the first person
  // does it, the next week the second person, and so on, wrapping round.
  function choreRotation(c) { return (c.rotation || []).filter((e) => memberBy(e)); }
  function choreWho(c, week) {
    const rot = choreRotation(c);
    if (!rot.length) return null;
    const n = Math.floor(daysBetween(c.start_week, week) / 7);
    return rot[((n % rot.length) + rot.length) % rot.length];
  }
  const choreDone = (id, week) => state.chore_done.find((d) => d.chore_id === id && d.week === week);
  function weekLabel(week) {
    const thisWeek = mondayOf(today());
    const range = `${fmtDate(week, { day: 'numeric', month: 'short' })} – ${fmtDate(addDays(week, 6), { day: 'numeric', month: 'short' })}`;
    const rel = week === thisWeek ? 'This week' : week === addDays(thisWeek, 7) ? 'Next week' : week === addDays(thisWeek, -7) ? 'Last week' : '';
    return { rel, range };
  }

  function choresView() {
    if (state.choresMissing) return `<h2>Chores</h2><div class="empty"><span class="big">🧹</span>The chores roster needs a quick database update.<br>Ask whoever set up the app to run the latest <b>schema.sql</b> in Supabase.</div>`;
    const week = state.week || mondayOf(today());
    const { rel, range } = weekLabel(week);
    const chores = [...state.chores].sort((a, b) => a.title.localeCompare(b.title));
    const head = `<div class="cal-head"><div><h2 style="margin:0">Chores</h2><div class="ev-meta">${esc(rel ? `${rel} · ${range}` : range)}</div></div>
      <div class="cal-nav">
        ${week !== mondayOf(today()) ? '<button class="btn small" data-act="chore-week" data-dir="0">This week</button>' : ''}
        <button class="iconbtn" data-act="chore-week" data-dir="-1" aria-label="Previous week">‹</button>
        <button class="iconbtn" data-act="chore-week" data-dir="1" aria-label="Next week">›</button>
      </div></div>`;
    if (!chores.length) return `${head}<div class="empty"><span class="big">🧹</span>No chores yet. Add one and pick who takes turns.<br><button class="btn primary small" style="margin-top:12px" data-act="new-chore">Add a chore</button></div>`;
    const rows = chores.map((c) => {
      const who = choreWho(c, week);
      const done = choreDone(c.id, week);
      const next = choreWho(c, addDays(week, 7));
      return `<div class="task${done ? ' done' : ''}">
        <input type="checkbox" data-act="toggle-chore" data-id="${esc(c.id)}" data-week="${week}" ${done ? 'checked' : ''} aria-label="Mark “${esc(c.title)}” done for this week">
        <div class="t-body" data-act="edit-chore" data-id="${esc(c.id)}" role="button" tabindex="0">
          <div class="t-title">${esc(c.title)}</div>
          <div class="t-meta">
            ${who ? `<span style="display:inline-flex;align-items:center;gap:4px">${avatar(who)}<b>${esc(who === state.me.email ? 'You' : nameOf(who))}</b></span>` : '<span>No one in the rotation</span>'}
            ${done ? `<span>✓ Done${done.done_by && done.done_by !== who ? ` by ${esc(nameOf(done.done_by))}` : ''}</span>` : ''}
            ${next && next !== who ? `<span>Next: ${esc(next === state.me.email ? 'you' : nameOf(next))}</span>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
    // Roster: who does what over the next 4 weeks
    const weeks = [0, 1, 2, 3].map((i) => addDays(week, i * 7));
    const grid = `<div class="roster-wrap"><table class="roster"><thead><tr><th>Chore</th>${weeks.map((w) => `<th>${esc(fmtDate(w, { day: 'numeric', month: 'short' }))}</th>`).join('')}</tr></thead>
      <tbody>${chores.map((c) => `<tr><td>${esc(c.title)}</td>${weeks.map((w) => { const p = choreWho(c, w); return `<td>${p ? `${avatar(p)}<span class="rn">${esc(nameOf(p))}</span>` : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    const mine = chores.filter((c) => choreWho(c, week) === state.me.email && !choreDone(c.id, week)).length;
    return `${head}
      ${mine ? `<div class="banner"><span>🧽 You have ${mine} chore${mine > 1 ? 's' : ''} to do ${rel === 'This week' ? 'this week' : 'that week'}.</span></div>` : ''}
      <div class="tasks">${rows}</div>
      <h3>Who's on what</h3>${grid}
      <p class="ev-meta">Jobs swap to the next person every Monday.</p>`;
  }

  function openChoreForm(id) {
    const c = id ? state.chores.find((x) => x.id === id) : { title: '', rotation: state.members.map((m) => m.email), notes: '' };
    if (!c) return;
    const week = mondayOf(today());
    const current = id ? choreWho(c, week) : state.me.email;
    const members = [...state.members].sort((a, b) => a.name.localeCompare(b.name));
    openSheet(() => `${sheetHead(id ? 'Edit chore' : 'New chore')}
      <form data-form="chore" data-id="${esc(id || '')}">
        <label class="field"><span>Chore</span><input type="text" name="title" required maxlength="100" value="${esc(c.title)}" placeholder="e.g. Take out the bins" autofocus></label>
        <div class="field"><span style="display:block;font-size:.85rem;color:var(--muted);margin-bottom:6px;font-weight:600">Who takes turns?</span>
          <div class="people">${members.map((m) => `<label class="person" style="cursor:pointer;padding-right:12px">
            <input type="checkbox" name="rot" value="${esc(m.email)}" ${c.rotation.includes(m.email) ? 'checked' : ''} style="accent-color:var(--accent)">${avatar(m.email)}${esc(m.name)}</label>`).join('')}</div></div>
        <label class="field"><span>Whose turn is it this week?</span><select name="first">${members.map((m) =>
          `<option value="${esc(m.email)}" ${m.email === current ? 'selected' : ''}>${esc(m.name)}${m.email === state.me.email ? ' (me)' : ''}</option>`).join('')}</select></label>
        <label class="field"><span>Notes (optional)</span><input type="text" name="notes" maxlength="300" value="${esc(c.notes || '')}" placeholder="e.g. Bins go out Thursday night"></label>
        <p class="ev-meta" style="margin:-4px 0 12px">It moves to the next person (in the order above) every Monday.</p>
        <div class="sheet-actions"><button class="btn primary" type="submit">${id ? 'Save' : 'Add chore'}</button><button class="btn" type="button" data-act="close">Cancel</button>
          <span class="spacer"></span>${id ? `<button class="btn danger" type="button" data-act="delete-chore" data-id="${esc(id)}">Delete</button>` : ''}</div>
      </form>`);
  }

  // ---------- Groceries ----------
  const toGet = () => state.groceries.filter((g) => !g.got);
  const byAisle = (list) => AISLES.map(([key, label]) => ({ label, items: list.filter((g) => aisleOf(g) === key).sort((a, b) => a.title.localeCompare(b.title)) })).filter((x) => x.items.length);

  function qtyStepper(g) {
    const btn = (d, sign, word) => `<button type="button" data-act="qty" data-id="${esc(g.id)}" data-d="${d}" ${stepQty(g.qty, d) ? '' : 'disabled'} aria-label="${word} ${esc(g.title)}">${sign}</button>`;
    return `<div class="stepper">${btn(-1, '−', 'Less')}<span>${esc(g.qty || '1')}</span>${btn(1, '+', 'More')}</div>`;
  }

  function groceryRow(g) {
    const by = g.got ? g.got_by : g.created_by;
    const note = by && by !== state.me.email ? `${g.got ? 'Got by' : 'Added by'} ${nameOf(by)}` : '';
    return `<div class="task${g.got ? ' done' : ''}">
      <input type="checkbox" data-act="toggle-grocery" data-id="${esc(g.id)}" ${g.got ? 'checked' : ''} aria-label="${esc(g.title)} is in the trolley">
      <div class="t-body" data-act="edit-grocery" data-id="${esc(g.id)}" role="button" tabindex="0">
        <div class="t-title">${esc(g.title)}${g.got && g.qty ? ` <span class="qty">${esc(g.qty)}</span>` : ''}</div>
        ${note ? `<div class="t-meta"><span>${esc(note)}</span></div>` : ''}
      </div>
      ${g.got ? '' : qtyStepper(g)}
    </div>`;
  }

  function groceriesView() {
    if (state.groceriesMissing) return `<h2>Groceries</h2><div class="empty"><span class="big">🛒</span>The grocery list needs a quick database update.<br>Ask whoever set up the app to run the latest <b>schema.sql</b> in Supabase.</div>`;
    const need = toGet();
    const got = state.groceries.filter((g) => g.got).sort((a, b) => a.title.localeCompare(b.title));
    return `<div class="cal-head"><div><h2>Groceries</h2><div class="ev-meta">${need.length ? `${need.length} to get` : 'Nothing to get'}</div></div>
        ${state.groceries.length ? '<button class="btn small" data-act="share-groceries">Send list</button>' : ''}</div>
      <form class="quickadd" data-form="quick-grocery">
        <input type="text" name="title" placeholder="2 milk, bread, 500g mince…" maxlength="500" autocomplete="off" aria-label="Add groceries, separated by commas">
        <button class="btn primary" type="submit">Add</button>
      </form>
      ${need.length ? byAisle(need).map((a) => `<h3>${esc(a.label)}</h3><div class="tasks">${a.items.map(groceryRow).join('')}</div>`).join('')
        : `<div class="empty"><span class="big">🛒</span>${got.length ? 'Got everything!' : 'The list is empty. Add what you need above.'}</div>`}
      ${got.length ? `<div class="cal-head" style="margin-top:20px"><h3 style="margin:0">In the trolley</h3><button class="btn small" data-act="clear-groceries">Clear ${got.length}</button></div>
        <div class="tasks">${got.map(groceryRow).join('')}</div>` : ''}`;
  }

  function openGroceryForm(id) {
    const g = id ? state.groceries.find((x) => x.id === id) : { title: '', qty: '' };
    if (!g) return;
    openSheet(() => `${sheetHead(id ? 'Edit item' : 'New item')}
      <form data-form="grocery" data-id="${esc(id || '')}">
        <label class="field"><span>Item</span><input type="text" name="title" required maxlength="100" value="${esc(g.title)}" placeholder="e.g. Milk" autocomplete="off" autofocus></label>
        <label class="field"><span>How much? (optional)</span><input type="text" name="qty" maxlength="40" value="${esc(g.qty || '')}" placeholder="e.g. 2 litres" autocomplete="off"></label>
        <label class="field"><span>Aisle</span><select name="aisle">${id ? '' : '<option value="">Choose for me</option>'}${AISLES.map(([k, l]) =>
          `<option value="${k}" ${id && aisleOf(g) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <div class="sheet-actions"><button class="btn primary" type="submit">${id ? 'Save' : 'Add item'}</button><button class="btn" type="button" data-act="close">Cancel</button>
          <span class="spacer"></span>${id ? `<button class="btn danger" type="button" data-act="delete-grocery" data-id="${esc(id)}">Delete</button>` : ''}</div>
      </form>`);
  }

  // Shows the list before sending, so it's clear what goes in the message: only things ticked into the trolley.
  function openSendList() {
    const picked = state.groceries.filter((g) => g.got);
    if (!picked.length) { toast('Tick the items you want to send first'); return; }
    const text = ['🛒 Grocery list', ...byAisle(picked).map((x) => `\n${x.label}\n${x.items.map((g) => `- ${g.title} (${g.qty || '1'})`).join('\n')}`),
      `\nOpen the list: ${location.origin + location.pathname}#groceries`].join('\n');
    openSheet(() => `${sheetHead('Send list')}
      <p class="ev-meta" style="margin-top:0">${picked.length} item${picked.length === 1 ? '' : 's'} in the trolley. Things not ticked are left out.</p>
      <textarea id="send-text" readonly rows="${Math.min(16, text.split('\n').length)}" aria-label="Grocery list to send">${esc(text)}</textarea>
      <div class="sheet-actions cal-buttons"><button class="btn primary" type="button" data-act="copy-groceries">Copy</button>
        <a class="btn" href="https://wa.me/?text=${esc(encodeURIComponent(text))}" target="_blank" rel="noopener">WhatsApp</a>
        ${navigator.share ? '<button class="btn" type="button" data-act="share-groceries-app">Share…</button>' : ''}</div>`);
  }

  // Adds items, skipping any already on the list. Anything in the trolley goes back on the list.
  async function addGroceries(items) {
    const same = (a, b) => a.title.toLowerCase() === b.title.toLowerCase();
    const fresh = [], back = [];
    let already = 0, changed = 0;
    for (const it of items) {
      if (fresh.some((x) => same(x, it)) || back.some((x) => same(x.old, it))) continue;
      const on = toGet().find((g) => same(g, it));
      // Already on the list: a new quantity replaces the old one.
      if (on && it.qty && it.qty !== on.qty) { await store.updateGrocery(on.id, { qty: it.qty }); changed++; continue; }
      if (on) { already++; continue; }
      const old = state.groceries.find((g) => same(g, it));
      if (old) back.push({ old, it }); else fresh.push({ title: it.title, qty: it.qty || null, aisle: it.aisle || guessAisle(it.title) });
    }
    if (fresh.length) await store.addGroceries(fresh);
    for (const { old, it } of back) {
      await store.updateGrocery(old.id, { got: false, got_by: null, ...(it.qty ? { qty: it.qty } : {}), ...(it.aisle ? { aisle: it.aisle } : {}) });
    }
    const n = fresh.length + back.length;
    const parts = [n && `${n === 1 ? (fresh[0] || back[0].old).title : `${n} items`} added`, changed && `${changed} quantit${changed === 1 ? 'y' : 'ies'} updated`, already && `${already} already on the list`].filter(Boolean);
    toast(parts.join(', '));
  }

  function familyView() {
    const admin = state.me.is_admin;
    const members = [...state.members].sort((a, b) => a.name.localeCompare(b.name));
    const rows = members.map((m) => `<div class="member">
      ${avatar(m.email, true)}
      <div class="m-body"><b>${esc(m.name)}</b>${m.email === state.me.email ? ' <span class="pill">You</span>' : ''}${m.is_admin ? ' <span class="pill going">Admin</span>' : ''}
        <div class="m-email">${esc(m.email)}</div></div>
      ${admin && m.email !== state.me.email ? `<button class="iconbtn" data-act="remove-member" data-email="${esc(m.email)}" aria-label="Remove ${esc(m.name)}">✕</button>` : ''}
    </div>`).join('');
    const swatches = COLORS.map((c) => `<button type="button" class="swatch${c === state.me.color ? ' on' : ''}" style="background:${c}" data-act="my-color" data-color="${c}" aria-label="Colour ${c}"></button>`).join('');
    return `<h2>Family</h2>
      <div class="card">${rows}</div>
      ${admin ? `<h3>Add a family member</h3>
      <form class="card" data-form="add-member">
        <div class="row">
          <label class="field"><span>Name</span><input type="text" name="name" required maxlength="60" placeholder="Aunty Mere"></label>
          <label class="field"><span>Email</span><input type="email" name="email" required placeholder="mere@example.com"></label>
        </div>
        <button class="btn primary" type="submit">Add to family</button>
        <p style="font-size:.85rem;color:var(--muted);margin:10px 0 0">Then send them the link to this app. They sign in with this email.</p>
      </form>` : ''}
      <h3>Me</h3>
      <form class="card" data-form="me">
        <label class="field"><span>My name</span><input type="text" name="name" required maxlength="60" value="${esc(state.me.name)}"></label>
        <div class="field"><span style="display:block;font-size:.85rem;color:var(--muted);margin-bottom:6px;font-weight:600">My colour</span><div class="swatches">${swatches}</div></div>
        <div class="sheet-actions"><button class="btn primary" type="submit">Save</button><span class="spacer"></span>${store.demo ? '' : '<button class="btn" type="button" data-act="signout">Sign out</button>'}</div>
      </form>
      <h3>Put it on your home screen</h3>
      <div class="card" style="font-size:.92rem">
        <p style="margin-top:0"><b>iPhone:</b> open this page in Safari, tap the Share button, then <b>Add to Home Screen</b>.</p>
        <p style="margin-bottom:0"><b>Android:</b> open it in Chrome, tap the ⋮ menu, then <b>Add to Home screen</b>.</p>
      </div>`;
  }

  // ---------- Sheets (pop-up panels) ----------
  function openSheet(renderFn, onMount, live) {
    closeSheet(true);
    const root = $('#sheet-root');
    const lastFocus = document.activeElement;
    const s = {
      rerender() {
        const scroll = root.querySelector('.sheet') ? root.querySelector('.sheet').scrollTop : 0;
        const html = renderFn();
        if (html === null) { closeSheet(); return; }
        const anim = !s.shown ? ' anim' : '';
        s.shown = true;
        root.innerHTML = `<div class="backdrop${anim}" data-act="backdrop"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
        root.querySelector('.sheet').scrollTop = scroll;
        if (onMount) onMount(root);
      },
      lastFocus,
      live: !!live,
    };
    openSheet.current = s;
    s.rerender();
    const f = root.querySelector('[autofocus]') || root.querySelector('.sheet button, .sheet input');
    if (f) f.focus();
    document.body.style.overflow = 'hidden';
  }
  function closeSheet(silent) {
    const s = openSheet.current;
    $('#sheet-root').innerHTML = '';
    document.body.style.overflow = '';
    openSheet.current = null;
    if (s && s.onClose) s.onClose();
    if (!silent && s && s.lastFocus && document.contains(s.lastFocus)) s.lastFocus.focus();
  }
  // In-app confirmation (works everywhere, unlike the browser's confirm box).
  function askConfirm(message, okLabel) {
    return new Promise((resolve) => {
      let answered = false;
      const done = (v) => { if (answered) return; answered = true; closeSheet(); resolve(v); };
      openSheet(() => `${sheetHead('Are you sure?')}<p>${esc(message)}</p>
        <div class="sheet-actions"><button class="btn danger" data-confirm="yes">${esc(okLabel)}</button><button class="btn" data-confirm="no" autofocus>Cancel</button></div>`,
      (root) => {
        root.querySelectorAll('[data-confirm]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); done(b.dataset.confirm === 'yes'); }));
      });
      const s = openSheet.current;
      s.onClose = () => { if (!answered) { answered = true; resolve(false); } };
    });
  }
  const sheetHead = (title) => `<div class="sheet-head"><h2>${esc(title)}</h2><button class="iconbtn" data-act="close" aria-label="Close">✕</button></div>`;

  function openEvent(id, occ) {
    openSheet(() => {
      const series = eventBy(id);
      if (!series) return null;
      // Show the date that was tapped; fall back to the next date if the event has changed.
      if (!occ || !isStart(series, occ)) {
        const next = nextOccurrence(series, today()) || occurrence(series, series.start_date);
        occ = next.occ;
      }
      const e = occurrence(series, occ);
      const mine = myRsvp(id, occ);
      const rs = rsvpsFor(id, occ);
      const group = (s) => rs.filter((r) => r.status === s);
      const replied = new Set(rs.map((r) => r.email));
      const noReply = state.members.filter((m) => !replied.has(m.email));
      const peopleRow = (label, list, cls) => (list.length ? `<div class="who-row"><span class="lbl ${cls || ''}">${label}</span><div class="people">${list.map((r) =>
        `<span class="person">${avatar(r.email)}${esc(nameOf(r.email))}${r.note ? ` <em>“${esc(r.note)}”</em>` : ''}</span>`).join('')}</div></div>` : '');
      const tasks = state.tasks.filter((t) => t.event_id === id).sort((a, b) => a.done - b.done);
      const maps = e.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.location)}` : '';
      return `${sheetHead(e.title)}
        <div class="detail-line"><span class="i">🗓️</span><span>${esc(whenText(e))}</span></div>
        ${repeats(e) ? `<div class="detail-line"><span class="i">🔁</span><span>${esc(repeatText(e))}</span></div>` : ''}
        ${e.location ? `<div class="detail-line"><span class="i">📍</span><a href="${maps}" target="_blank" rel="noopener">${esc(e.location)}</a></div>` : ''}
        <div class="detail-line"><span class="i">✍️</span><span>Added by ${esc(nameOf(e.created_by))}</span></div>
        ${e.notes ? `<div class="notes">${esc(e.notes)}</div>` : ''}

        <h3>Are you coming${repeats(e) ? ` on ${esc(fmtDate(occ, { weekday: 'long', day: 'numeric', month: 'short' }))}` : ''}?</h3>
        <div class="rsvp">${Object.entries(STATUS).map(([k, s]) =>
          `<button class="${k}${mine && mine.status === k ? ' on' : ''}" data-act="rsvp" data-id="${esc(id)}" data-occ="${esc(occ)}" data-status="${k}" aria-pressed="${mine && mine.status === k}"><span class="e">${s.emoji}</span>${esc(s.label)}</button>`).join('')}</div>
        ${mine ? `<form class="quickadd" data-form="rsvp-note" data-id="${esc(id)}" data-occ="${esc(occ)}" style="margin-top:10px">
          <input type="text" name="note" maxlength="300" placeholder="Add a note (optional), e.g. “Bringing dessert”" value="${esc(mine.note || '')}" aria-label="RSVP note">
          <button class="btn" type="submit">Save</button></form>` : ''}

        <h3>Who's coming</h3>
        <div class="who">
          ${peopleRow('👍 Going', group('going'))}
          ${peopleRow('🤔 Maybe', group('maybe'))}
          ${peopleRow("🙁 Can't go", group('no'))}
          ${noReply.length ? `<div class="who-row"><span class="lbl">⏳ No reply</span><div class="people">${noReply.map((m) => `<span class="person">${avatar(m.email)}${esc(m.name)}</span>`).join('')}</div></div>` : ''}
        </div>

        <h3>Add to your calendar</h3>
        <p class="ev-meta" style="margin:0 0 8px">Get an alert ${e.start_time ? 'the day before and 2 hours before' : 'at 9am the day before'}.${repeats(e) ? ' Every date is added.' : ''}</p>
        <div class="sheet-actions cal-buttons" style="margin-top:0">
          <button class="btn" data-act="add-calendar" data-id="${esc(id)}">Apple Calendar</button>
          <a class="btn" href="${esc(googleCalendarUrl(series))}" target="_blank" rel="noopener">Google Calendar</a>
          <button class="btn" data-act="add-calendar" data-id="${esc(id)}">Outlook / other</button>
        </div>

        <h3>Tasks for this event</h3>
        <form class="quickadd" data-form="event-task" data-id="${esc(id)}">
          <input type="text" name="title" placeholder="e.g. Bring chairs" maxlength="300" aria-label="New task for this event">
          <button class="btn primary" type="submit">Add</button>
        </form>
        <div class="tasks">${tasks.length ? tasks.map((t) => taskRow(t, false)).join('') : '<div class="ev-meta">No tasks yet.</div>'}</div>

        <div class="sheet-actions">
          <button class="btn" data-act="edit-event" data-id="${esc(id)}">Edit</button>
          <button class="btn" data-act="copy-event" data-id="${esc(id)}" data-occ="${esc(occ)}">Share</button>
          <span class="spacer"></span>
          <button class="btn danger" data-act="delete-event" data-id="${esc(id)}">Delete</button>
        </div>`;
    }, null, true);
  }

  function openEventForm(id, date) {
    const e = id ? eventBy(id) : { title: '', start_date: date || state.selected || today(), end_date: null, start_time: '', end_time: '', location: '', notes: '', repeat: 'none', repeat_until: null };
    const rep = e.repeat || 'none';
    const allDay = id ? !e.start_time : false;
    openSheet(() => `${sheetHead(id ? 'Edit event' : 'New event')}
      <form data-form="event" data-id="${esc(id || '')}">
        <label class="field"><span>What's happening?</span><input type="text" name="title" required maxlength="200" value="${esc(e.title)}" placeholder="e.g. Sunday roast" autofocus></label>
        <div class="row">
          <label class="field"><span>Date</span><input type="date" name="start_date" required value="${esc(e.start_date)}"></label>
          <label class="field"><span>Ends (if more than one day)</span><input type="date" name="end_date" value="${esc(e.end_date || '')}"></label>
        </div>
        <label class="check"><input type="checkbox" name="all_day" ${allDay ? 'checked' : ''}> All day</label>
        <div class="row" data-times ${allDay ? 'hidden' : ''}>
          <label class="field"><span>Starts</span><input type="time" name="start_time" value="${esc(hhmm(e.start_time) || (id ? '' : '12:00'))}"></label>
          <label class="field"><span>Ends (optional)</span><input type="time" name="end_time" value="${esc(hhmm(e.end_time))}"></label>
        </div>
        <div class="row">
          <label class="field"><span>Repeats</span><select name="repeat">${Object.entries(REPEAT).map(([k, l]) => `<option value="${k}" ${k === rep ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          <label class="field" data-until ${rep === 'none' ? 'hidden' : ''}><span>Until (optional)</span><input type="date" name="repeat_until" value="${esc(e.repeat_until || '')}"></label>
        </div>
        ${id && rep !== 'none' ? '<p class="ev-meta" style="margin:-4px 0 12px">Changes apply to every date of this repeating event.</p>' : ''}
        <label class="field"><span>Where (optional)</span><input type="text" name="location" maxlength="300" value="${esc(e.location || '')}" placeholder="Address or place"></label>
        <label class="field"><span>Notes (optional)</span><textarea name="notes" maxlength="5000" placeholder="What to bring, parking, dress code…">${esc(e.notes || '')}</textarea></label>
        <div class="sheet-actions"><button class="btn primary" type="submit">${id ? 'Save changes' : 'Add event'}</button><button class="btn" type="button" data-act="${id ? 'open-event' : 'close'}" data-id="${esc(id || '')}">Cancel</button></div>
      </form>`, (root) => {
      const cb = root.querySelector('[name=all_day]');
      cb.addEventListener('change', () => { root.querySelector('[data-times]').hidden = cb.checked; });
      const rs = root.querySelector('[name=repeat]');
      rs.addEventListener('change', () => { root.querySelector('[data-until]').hidden = rs.value === 'none'; });
    });
  }

  function openTaskForm(id, preset) {
    const t = id ? state.tasks.find((x) => x.id === id) : { title: '', assigned_to: null, due_date: null, event_id: null, ...preset };
    if (!t) return;
    const upcoming = state.events.map((e) => nextOccurrence(e, today()) || (e.id === t.event_id ? occurrence(e, e.start_date) : null)).filter(Boolean).sort(sortEvents);
    openSheet(() => `${sheetHead(id ? 'Edit task' : 'New task')}
      <form data-form="task" data-id="${esc(id || '')}">
        <label class="field"><span>Task</span><input type="text" name="title" required maxlength="300" value="${esc(t.title)}" placeholder="e.g. Pick up Nana" autofocus></label>
        <div class="row">
          <label class="field"><span>Who's doing it?</span><select name="assigned_to"><option value="">Anyone</option>${[...state.members].sort((a, b) => a.name.localeCompare(b.name)).map((m) =>
            `<option value="${esc(m.email)}" ${m.email === t.assigned_to ? 'selected' : ''}>${esc(m.name)}${m.email === state.me.email ? ' (me)' : ''}</option>`).join('')}</select></label>
          <label class="field"><span>Due (optional)</span><input type="date" name="due_date" value="${esc(t.due_date || '')}"></label>
        </div>
        <label class="field"><span>For an event? (optional)</span><select name="event_id"><option value="">No event</option>${upcoming.map((e) =>
          `<option value="${esc(e.id)}" ${e.id === t.event_id ? 'selected' : ''}>${esc(e.title)} · ${esc(fmtDate(e.start_date))}</option>`).join('')}</select></label>
        ${visibilityField(t, !id || t.created_by === state.me.email)}
        <div class="sheet-actions"><button class="btn primary" type="submit">${id ? 'Save' : 'Add task'}</button><button class="btn" type="button" data-act="close">Cancel</button>
          ${id ? `<button class="btn" type="button" data-act="share-task" data-id="${esc(id)}">Share</button>` : ''}
          <span class="spacer"></span>${id ? `<button class="btn danger" type="button" data-act="delete-task" data-id="${esc(id)}">Delete</button>` : ''}</div>
      </form>`, (root) => {
      const sel = root.querySelector('[name=visibility]');
      if (sel) sel.addEventListener('change', () => { root.querySelector('[data-people]').hidden = sel.value !== 'some'; });
    });
  }

  // "Who can see this?" Only the person who created a task can change it.
  function visibilityField(t, editable) {
    if (!editable) return `<p class="ev-meta" style="margin:0 0 12px">${esc(visibilityText(t))}. Only ${esc(nameOf(t.created_by))} can change who sees this task.</p>`;
    const mode = t.shared_with == null ? 'all' : t.shared_with.length ? 'some' : 'me';
    const others = [...state.members].filter((m) => m.email !== state.me.email).sort((a, b) => a.name.localeCompare(b.name));
    return `<label class="field"><span>Who can see this?</span><select name="visibility">
        <option value="all" ${mode === 'all' ? 'selected' : ''}>Everyone in the family</option>
        <option value="me" ${mode === 'me' ? 'selected' : ''}>Just me (private)</option>
        <option value="some" ${mode === 'some' ? 'selected' : ''}>Me and people I choose</option>
      </select></label>
      <div class="field" data-people ${mode === 'some' ? '' : 'hidden'}>
        <div class="people" style="margin-bottom:4px">${others.map((m) => `<label class="person" style="cursor:pointer;padding-right:12px">
          <input type="checkbox" name="share" value="${esc(m.email)}" ${t.shared_with && t.shared_with.includes(m.email) ? 'checked' : ''} style="accent-color:var(--accent)">${avatar(m.email)}${esc(m.name)}</label>`).join('')}</div>
        <p class="ev-meta" style="margin:4px 0 0">The person doing the task can always see it.</p>
      </div>`;
  }

  // ---------- Actions ----------
  async function run(fn, okMsg) {
    try { await fn(); if (okMsg) toast(okMsg); await refresh(); } catch (e) { fail(e); }
  }

  const actions = {
    'pick-day': (el) => { state.selected = el.dataset.date; if (state.selected.slice(0, 8) + '01' !== state.month) state.month = state.selected.slice(0, 8) + '01'; render(); },
    month: (el) => { const d = parse(state.month); d.setMonth(d.getMonth() + Number(el.dataset.dir)); state.month = toISO(d); render(); },
    today: () => { state.selected = today(); state.month = today().slice(0, 8) + '01'; render(); },
    'open-event': (el) => openEvent(el.dataset.id, el.dataset.occ),
    'new-event': (el) => openEventForm(null, el.dataset.date),
    'edit-event': (el) => openEventForm(el.dataset.id),
    'delete-event': async (el) => {
      const e = eventBy(el.dataset.id);
      if (!e) return;
      const msg = repeats(e)
        ? `Delete “${e.title}”? This repeats ${REPEAT[e.repeat].toLowerCase()}, and every date will be deleted, with all RSVPs and tasks.`
        : `Delete “${e.title}”? Its RSVPs and tasks will be deleted too.`;
      if (!(await askConfirm(msg, 'Delete event'))) return;
      run(() => store.deleteEvent(e.id), 'Event deleted');
    },
    'copy-event': async (el) => {
      const series = eventBy(el.dataset.id);
      const e = el.dataset.occ ? occurrence(series, el.dataset.occ) : series;
      const text = `${e.title}\n${whenText(e)}${repeats(e) ? `\n${repeatText(e)}` : ''}${e.location ? `\n${e.location}` : ''}\nRSVP here: ${location.origin + location.pathname}`;
      try {
        if (navigator.share) { await navigator.share({ title: e.title, text }); return; }
      } catch (err) { if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message to the family.'); }
      catch (err) { toast('Could not copy automatically on this device.', true); }
    },
    'add-calendar': (el) => downloadIcs(eventBy(el.dataset.id)),
    'add-all-calendar': () => openSheet(() => {
      const t = today();
      const list = state.events.filter((e) => nextOccurrence(e, t));
      return `${sheetHead('Add all events to your calendar')}
        <p>This adds the ${list.length} upcoming event${list.length === 1 ? '' : 's'} (with their repeats) to your phone or computer calendar, with alerts.</p>
        <p class="ev-meta"><b>iPhone, iPad or Mac:</b> tap the button, then open the file and tap <b>Add All</b>.<br>
        <b>Google Calendar:</b> tap the button to save the file, then on a computer go to <a href="https://calendar.google.com/calendar/r/settings/export" target="_blank" rel="noopener">Google Calendar settings, Import</a> and choose it.<br>
        Events added later won't appear automatically. Add those one at a time, or do this again.</p>
        <div class="sheet-actions"><button class="btn primary" data-act="download-all">📅 Download calendar file</button><button class="btn" data-act="close">Close</button></div>`;
    }),
    'download-all': () => {
      const list = state.events.filter((e) => nextOccurrence(e, today()));
      downloadIcs(list, `${(CFG.familyName || 'family').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-')}-events.ics`);
    },
    rsvp: (el) => {
      const id = el.dataset.id, occ = el.dataset.occ, status = el.dataset.status;
      const mine = myRsvp(id, occ);
      const next = mine && mine.status === status ? null : status;
      run(() => store.setRsvp(id, occ, next, mine ? mine.note : null), next ? `RSVP saved: ${STATUS[next].label}` : 'RSVP cleared');
    },
    'toggle-task': (el) => {
      const t = state.tasks.find((x) => x.id === el.dataset.id);
      if (t) run(() => store.saveTask({ ...t, done: el.checked }), el.checked ? 'Nice work! ✅' : null);
    },
    'edit-task': (el) => openTaskForm(el.dataset.id),
    'new-chore': () => openChoreForm(null),
    'edit-chore': (el) => openChoreForm(el.dataset.id),
    'chore-week': (el) => { const d = Number(el.dataset.dir); state.week = d === 0 ? mondayOf(today()) : addDays(state.week || mondayOf(today()), d * 7); render(); },
    'toggle-chore': (el) => run(() => store.setChoreDone(el.dataset.id, el.dataset.week, el.checked), el.checked ? 'Chore done! 🧽' : null),
    'delete-chore': async (el) => {
      const c = state.chores.find((x) => x.id === el.dataset.id);
      if (c && (await askConfirm(`Delete the chore “${c.title}”?`, 'Delete chore'))) run(() => store.deleteChore(c.id), 'Chore deleted');
    },
    'edit-grocery': (el) => openGroceryForm(el.dataset.id),
    // Ticks show straight away and save in the background, so it feels quick in the shop.
    'toggle-grocery': async (el) => {
      const g = state.groceries.find((x) => x.id === el.dataset.id);
      if (!g) return;
      const before = { got: g.got, got_by: g.got_by };
      const patch = { got: el.checked, got_by: el.checked ? state.me.email : null };
      Object.assign(g, patch);
      grocerySaves++;
      render();
      try { await store.updateGrocery(g.id, patch); } catch (e) { Object.assign(g, before); render(); fail(e); return; } finally { grocerySaves--; }
      if (!grocerySaves) refresh();
    },
    // Quick taps on − / + are saved together once the tapping stops.
    qty: (el) => {
      const g = state.groceries.find((x) => x.id === el.dataset.id);
      const next = g && stepQty(g.qty, Number(el.dataset.d));
      if (!next) return;
      const p = qtySaves[g.id] || (qtySaves[g.id] = { before: g.qty });
      if (p.timer) clearTimeout(p.timer); else grocerySaves++;
      g.qty = next;
      render();
      const again = document.querySelector(`.stepper [data-id="${CSS.escape(g.id)}"][data-d="${el.dataset.d}"]`);
      if (again) again.focus({ preventScroll: true });
      p.timer = setTimeout(async () => {
        delete qtySaves[g.id];
        try { await store.updateGrocery(g.id, { qty: next }); } catch (e) { g.qty = p.before; render(); fail(e); return; } finally { grocerySaves--; }
        if (!grocerySaves) refresh();
      }, 500);
    },
    'clear-groceries': async () => {
      const ids = state.groceries.filter((g) => g.got).map((g) => g.id);
      if (ids.length && (await askConfirm(`Clear ${ids.length} item${ids.length === 1 ? '' : 's'} from the trolley? Things still to get stay on the list.`, 'Clear'))) run(() => store.deleteGroceries(ids, true), 'Trolley cleared');
    },
    'delete-grocery': (el) => { closeSheet(true); run(() => store.deleteGroceries([el.dataset.id]), 'Item deleted'); },
    'share-groceries': () => openSendList(),
    'copy-groceries': async () => {
      const box = $('#send-text');
      try { await navigator.clipboard.writeText(box.value); toast('Copied. Paste it into a message.'); }
      catch (err) { box.focus(); box.select(); toast('Press Cmd + C (or Ctrl + C) to copy the selected list.'); }
    },
    'share-groceries-app': async () => {
      try { await navigator.share({ text: $('#send-text').value }); }
      catch (err) { if (!err || err.name !== 'AbortError') toast('Sharing is not available here. Use Copy or WhatsApp instead.', true); }
    },
    'share-task': async (el) => {
      const t = state.tasks.find((x) => x.id === el.dataset.id);
      if (!t) return;
      const ev = t.event_id && eventBy(t.event_id);
      const text = [`✅ ${t.title}`, t.assigned_to ? `For: ${nameOf(t.assigned_to)}` : '', t.due_date ? `Due: ${fmtDate(t.due_date)}` : '', ev ? `For the event: ${ev.title}` : '',
        `Open the family app: ${location.origin + location.pathname}#tasks`].filter(Boolean).join('\n');
      try { if (navigator.share) { await navigator.share({ title: t.title, text }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message.'); } catch (err) { toast('Could not copy automatically on this device.', true); }
    },
    'delete-task': (el) => { closeSheet(true); run(() => store.deleteTask(el.dataset.id), 'Task deleted'); },
    'task-filter': (el) => { state.taskFilter = el.dataset.f; render(); },
    'remove-member': async (el) => {
      const m = memberBy(el.dataset.email);
      if (m && (await askConfirm(`Remove ${m.name} from the family? They won't be able to see events any more.`, 'Remove'))) run(() => store.removeMember(m.email), `${m.name} removed`);
    },
    'my-color': (el) => run(() => store.updateMember(state.me.email, { color: el.dataset.color }), 'Colour updated'),
    signout: async () => { await store.signOut(); state.me = null; state.phase = 'signin'; render(); },
    retry: () => start(),
    'back-signin': () => { state.phase = 'signin'; render(); },
    'reset-demo': async () => { if (await askConfirm('Reset the demo back to the sample data? Anything you added will be cleared.', 'Reset demo')) { await store.signOut(); start(); } },
    close: () => closeSheet(),
    backdrop: (el, ev) => { if (ev.target === el) closeSheet(); },
  };

  const forms = {
    signin: async (f) => {
      const email = f.email.value.trim().toLowerCase();
      const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Sending…';
      try { await store.signIn(email); state.sentTo = email; state.phase = 'sent'; render(); } catch (e) {
        // Supabase's free email service only sends a few emails per hour.
        if (e && (e.status === 429 || /rate limit/i.test(e.message || ''))) toast('Too many sign-in emails were sent in the last hour. Please try again in about an hour.', true);
        else fail(e);
        btn.disabled = false; btn.textContent = 'Email me a sign-in link';
      }
    },
    event: (f) => {
      const allDay = f.all_day.checked;
      const ev = {
        id: f.dataset.id || undefined,
        title: f.title.value.trim(),
        start_date: f.start_date.value,
        end_date: clean(f.end_date.value),
        start_time: allDay ? null : clean(f.start_time.value),
        end_time: allDay ? null : clean(f.end_time.value),
        location: clean(f.location.value),
        notes: clean(f.notes.value),
        repeat: f.repeat.value,
        repeat_until: f.repeat.value === 'none' ? null : clean(f.repeat_until.value),
      };
      if (!ev.title) return toast('Please give the event a name', true);
      if (ev.repeat_until && ev.repeat_until < ev.start_date) return toast('The "until" date is before the first date', true);
      if (ev.end_date && ev.end_date < ev.start_date) return toast('The end date is before the start date', true);
      if (ev.end_date === ev.start_date) ev.end_date = null;
      if (!ev.start_time) ev.end_time = null;
      run(async () => {
        const saved = await store.saveEvent(ev);
        state.selected = saved.start_date;
        state.month = saved.start_date.slice(0, 8) + '01';
        await refresh();
        openEvent(saved.id, saved.start_date);
      }, ev.id ? 'Event updated' : 'Event added');
    },
    chore: (f) => {
      const title = f.title.value.trim();
      // Rotation in name order, starting from whoever's turn it is this week.
      const picked = [...f.querySelectorAll('[name=rot]:checked')].map((c) => c.value);
      if (!title) return toast('Please give the chore a name', true);
      if (!picked.length) return toast('Pick at least one person to take turns', true);
      const first = picked.includes(f.first.value) ? f.first.value : picked[0];
      const i = picked.indexOf(first);
      const rotation = [...picked.slice(i), ...picked.slice(0, i)];
      closeSheet();
      run(() => store.saveChore({ id: f.dataset.id || undefined, title, rotation, start_week: mondayOf(today()), notes: clean(f.notes.value) }), f.dataset.id ? 'Chore updated' : 'Chore added');
    },
    'quick-grocery': async (f) => {
      const items = f.title.value.split(/[,\n]/).map((x) => parseItem(x.slice(0, 100))).filter((x) => x.title);
      if (!items.length) return;
      const btn = f.querySelector('button'); btn.disabled = true;
      try { await addGroceries(items); } catch (e) { btn.disabled = false; fail(e); return; }
      await refresh();
      const next = $('[data-form=quick-grocery] input'); // ready to type the next thing
      if (next && !openSheet.current) next.focus();
    },
    grocery: (f) => {
      const title = f.title.value.trim();
      if (!title) return toast('Please name the item', true);
      const item = { title, qty: clean(f.qty.value), aisle: f.aisle.value };
      const id = f.dataset.id;
      closeSheet();
      if (id) run(() => store.updateGrocery(id, item), 'Item updated');
      else run(() => addGroceries([item]));
    },
    task: (f) => {
      const t = {
        ...(f.dataset.id ? state.tasks.find((x) => x.id === f.dataset.id) : {}),
        id: f.dataset.id || undefined,
        title: f.title.value.trim(),
        assigned_to: clean(f.assigned_to.value),
        due_date: clean(f.due_date.value),
        event_id: clean(f.event_id.value),
      };
      if (f.visibility) {
        const v = f.visibility.value;
        t.shared_with = v === 'all' ? null : v === 'me' ? [] : [...f.querySelectorAll('[name=share]:checked')].map((c) => c.value);
        if (v === 'some' && !t.shared_with.length) return toast('Pick at least one person to share with, or choose "Just me"', true);
      }
      if (!t.title) return toast('Please describe the task', true);
      closeSheet();
      run(() => store.saveTask(t), f.dataset.id ? 'Task updated' : 'Task added');
    },
    'quick-task': (f) => {
      const title = f.title.value.trim();
      if (!title) return;
      run(() => store.saveTask({ title, assigned_to: state.taskFilter === 'mine' ? state.me.email : null, event_id: null, due_date: null, done: false }), 'Task added');
    },
    'event-task': (f) => {
      const title = f.title.value.trim();
      if (!title) return;
      run(() => store.saveTask({ title, event_id: f.dataset.id, assigned_to: null, due_date: null, done: false }), 'Task added');
    },
    'rsvp-note': (f) => {
      const mine = myRsvp(f.dataset.id, f.dataset.occ);
      if (mine) run(() => store.setRsvp(f.dataset.id, f.dataset.occ, mine.status, clean(f.note.value)), 'Note saved');
    },
    'add-member': (f) => {
      const email = f.email.value.trim().toLowerCase();
      const name = f.name.value.trim();
      const used = new Set(state.members.map((m) => m.color));
      const color = COLORS.find((c) => !used.has(c)) || COLORS[state.members.length % COLORS.length];
      run(() => store.addMember({ email, name, color }), `${name} added to the family`);
    },
    me: (f) => {
      const name = f.name.value.trim();
      if (name) run(() => store.updateMember(state.me.email, { name }), 'Saved');
    },
  };

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || el.tagName === 'INPUT') return;
    const fn = actions[el.dataset.act];
    if (fn) { if (el.tagName === 'A') ev.preventDefault(); fn(el, ev); }
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.matches('input[type=checkbox][data-act]')) actions[el.dataset.act](el, ev);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && openSheet.current) closeSheet();
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[role=button][data-act]')) { ev.preventDefault(); ev.target.click(); }
  });
  document.addEventListener('submit', (ev) => {
    const f = ev.target.closest('form[data-form]');
    if (!f) return;
    ev.preventDefault();
    const fn = forms[f.dataset.form];
    if (fn) fn(f);
  });
  // Pasting a list from Notes: browsers squash the lines together, so turn line breaks into commas first.
  document.addEventListener('paste', (ev) => {
    const el = ev.target;
    const text = ev.clipboardData && ev.clipboardData.getData('text');
    if (!text || !/\n/.test(text.trim()) || !el.matches('[data-form=quick-grocery] input')) return;
    ev.preventDefault();
    el.setRangeText(text.trim().split(/\s*\n\s*/).map((x) => x.replace(/^[-•*]\s+/, '')).join(', '), el.selectionStart, el.selectionEnd, 'end');
  });
  $('#fab').addEventListener('click', () => {
    const v = view();
    if (v === 'tasks') openTaskForm(null, state.taskFilter === 'mine' ? { assigned_to: state.me.email } : {});
    else if (v === 'chores') openChoreForm(null);
    else openEventForm(null);
  });
  window.addEventListener('hashchange', () => { closeSheet(true); render(); window.scrollTo(0, 0); });

  // Keep everyone's view fresh without needing to reload.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  // The grocery list checks more often, for when two people are shopping. Never while someone is typing in the page.
  const typing = () => { const a = document.activeElement; return !!(a && a.matches('#view input[type=text]') && a.value); };
  let lastPoll = Date.now();
  setInterval(() => {
    if (document.hidden || openSheet.current || typing() || Date.now() - lastPoll < (view() === 'groceries' ? 14000 : 59000)) return;
    lastPoll = Date.now();
    refresh();
  }, 5000);

  // ---------- Start ----------
  (async () => {
    try {
      if (!DEMO && !window.supabase) throw new Error('Could not load the sign-in library. Check your internet connection.');
      store = DEMO ? makeDemoStore() : makeSupabaseStore(() => start());
      await store.init();
      await start();
    } catch (e) {
      fail(e);
      $('#view').innerHTML = `<div class="empty"><span class="big">😕</span>${esc(e.message || 'The app could not start.')}<br><button class="btn" style="margin-top:12px" onclick="location.reload()">Reload</button></div>`;
    }
  })();
})();
