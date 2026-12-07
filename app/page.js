'use client';

import { useEffect, useRef, useState } from 'react';

const CUISINES = ['Indian', 'Italian', 'Mexican', 'Chinese', 'Thai', 'Mediterranean', 'Middle Eastern', 'American'];
const EXAMPLE = 'I have cooked rice, 4 eggs, spinach, an onion and some tomatoes. Cooking for 2, I have 25 minutes.';
const SAVED_KEY = 'p2p.savedMeal.v1';
const SESSION_KEY = 'p2p.session.v1';

async function postJSON(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function readSaved() {
  try {
    const raw = window.localStorage.getItem(SAVED_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSaved(recipe) {
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(recipe));
    return true;
  } catch {
    return false;
  }
}

// ---------- Voice input (browser speech-to-text, optional) ----------
function useVoice(onText) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);
  const wantRef = useRef(false);
  const restartsRef = useRef(0);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(() => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) return;
    setSupported(true);
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = navigator.language || 'en-US';
    rec.onresult = (event) => {
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) text += event.results[i][0].transcript;
      }
      if (text.trim()) onTextRef.current(text.trim());
    };
    rec.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        wantRef.current = false;
        setListening(false);
      }
    };
    rec.onend = () => {
      // Browsers often stop after a short pause; resume a few times while the user still wants to talk.
      if (wantRef.current && restartsRef.current < 5) {
        restartsRef.current += 1;
        try {
          rec.start();
          return;
        } catch {}
      }
      wantRef.current = false;
      setListening(false);
    };
    recRef.current = rec;
    return () => {
      wantRef.current = false;
      try {
        rec.stop();
      } catch {}
    };
  }, []);

  const toggle = () => {
    const rec = recRef.current;
    if (!rec) return;
    if (listening) {
      wantRef.current = false;
      try {
        rec.stop();
      } catch {}
      setListening(false);
    } else {
      wantRef.current = true;
      restartsRef.current = 0;
      try {
        rec.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    }
  };

  return { supported, listening, toggle };
}

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="22" />
    </svg>
  );
}


// WhatsApp feedback: opens a chat with a pre-filled message. With
// NEXT_PUBLIC_FEEDBACK_WHATSAPP set (international digits, e.g. 4917612345678),
// it opens the owner's chat directly; without it, the person picks a contact.
const FEEDBACK_NUMBER = (process.env.NEXT_PUBLIC_FEEDBACK_WHATSAPP || '').replace(/\D/g, '');

function whatsappLink(text) {
  const base = FEEDBACK_NUMBER ? `https://wa.me/${FEEDBACK_NUMBER}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
  );
}

function FeedbackLink({ text, label }) {
  return (
    <a className="btn feedback" href={whatsappLink(text)} target="_blank" rel="noopener noreferrer">
      <WhatsAppIcon />
      {label}
    </a>
  );
}

// ---------- Screens ----------
function Landing({ text, setText, onReview, busy, error }) {
  const voice = useVoice((spoken) => setText((t) => (t ? `${t.trim()} ${spoken}` : spoken)));
  return (
    <>
      <h1>Cook with what you have.</h1>
      <p className="lead">Tell us what's in your fridge and pantry. Get two dinner ideas and see what's missing before you pick.</p>
      <div className="card">
        <label htmlFor="pantry">What do you have?</label>
        <textarea
          id="pantry"
          value={text}
          maxLength={600}
          placeholder="e.g. cooked rice, 4 eggs, spinach, an onion. Cooking for 3, I have 25 minutes."
          onChange={(e) => setText(e.target.value)}
        />
        {voice.listening && <p className="small" role="status">Listening… tap the mic again when you're done.</p>}
        <div className="row" style={{ marginTop: 12 }}>
          {voice.supported && (
            <button
              type="button"
              className={`btn icon${voice.listening ? ' live' : ''}`}
              onClick={voice.toggle}
              aria-label={voice.listening ? 'Stop voice input' : 'Speak what you have'}
              aria-pressed={voice.listening}
            >
              <MicIcon />
            </button>
          )}
          <button type="button" className="btn" onClick={() => onReview(EXAMPLE, true)} disabled={busy}>
            Try an example
          </button>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <button
          type="button"
          className="btn primary block"
          style={{ marginTop: 14 }}
          onClick={() => onReview(text)}
          disabled={busy || text.trim().length < 2}
        >
          {busy ? (<><span className="spinner" aria-hidden="true" />Reading your list…</>) : 'Review my ingredients'}
        </button>
      </div>
      <p className="small">No sign-up. Your list is sent to AI services (Groq, with Google Gemini as backup) to suggest recipes, so don't include personal details.</p>
    </>
  );
}

function Review({ items, setItems, minutes, setMinutes, servings, setServings, cuisines, setCuisines, onBack, onGenerate, busy, error }) {
  const [newItem, setNewItem] = useState('');
  const active = items.filter((i) => i.on);

  const toggleItem = (idx) => setItems(items.map((it, i) => (i === idx ? { ...it, on: !it.on } : it)));
  const removeItem = (idx) => setItems(items.filter((_, i) => i !== idx));
  const addItem = () => {
    const name = newItem.trim().toLowerCase().slice(0, 40);
    if (name.length < 2) return;
    if (!items.some((i) => i.name === name) && items.length < 25) setItems([...items, { name, on: true, added: true }]);
    setNewItem('');
  };
  const toggleCuisine = (c) => {
    if (c === 'Any') return setCuisines([]);
    if (cuisines.includes(c)) return setCuisines(cuisines.filter((x) => x !== c));
    setCuisines(cuisines.length >= 2 ? [cuisines[1], c] : [...cuisines, c]);
  };

  return (
    <>
      <button type="button" className="btn" onClick={onBack} style={{ marginBottom: 14 }}>← Edit description</button>
      <h1>Check your ingredients</h1>
      <p className="lead">Tap × to remove an item, or tap its name to skip it this time. Add anything we missed, with amounts if you like (e.g. "eggs (4)").</p>

      <div className="card stack">
        <div className="chips" aria-label="Your ingredients">
          {items.map((it, idx) => (
            <span key={it.name} className={`chip-wrap${it.on ? '' : ' off'}`}>
              <button type="button" className={`chip${it.on ? '' : ' off'}`} aria-pressed={it.on} onClick={() => toggleItem(idx)}>
                {it.name}
              </button>
              <button type="button" className="chip-x" aria-label={`Remove ${it.name}`} onClick={() => removeItem(idx)}>×</button>
            </span>
          ))}
          {items.length === 0 && <p className="small">No ingredients yet. Add one below.</p>}
        </div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); addItem(); }}>
          <label htmlFor="add" className="sr-only">Add an ingredient</label>
          <input id="add" type="text" value={newItem} maxLength={40} placeholder="Add an ingredient" onChange={(e) => setNewItem(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          <button type="submit" className="btn">Add</button>
        </form>
      </div>

      <div className="card stack">
        <div>
          <label htmlFor="servings">Cooking for (people)</label>
          <input id="servings" type="number" inputMode="numeric" min={1} max={12} value={servings} onChange={(e) => setServings(e.target.value ? Math.min(12, Math.max(1, Number(e.target.value))) : 2)} style={{ maxWidth: 160 }} />
        </div>
        <div>
          <label htmlFor="minutes">Time to cook (minutes)</label>
          <input id="minutes" type="number" inputMode="numeric" min={5} max={240} value={minutes ?? ''} placeholder="No limit" onChange={(e) => setMinutes(e.target.value ? Number(e.target.value) : null)} style={{ maxWidth: 160 }} />
        </div>
        <div>
          <span id="cuisine-label" style={{ display: 'block', fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Cuisine (up to 2)</span>
          <div className="chips" role="group" aria-labelledby="cuisine-label">
            {['Any', ...CUISINES].map((c) => {
              const on = c === 'Any' ? cuisines.length === 0 : cuisines.includes(c);
              return (
                <button key={c} type="button" className={`chip choice${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggleCuisine(c)}>
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      <button type="button" className="btn primary block" onClick={onGenerate} disabled={busy || active.length === 0}>
        {busy ? (<><span className="spinner" aria-hidden="true" />Finding two dinners…</>) : `Show 2 recipes with ${active.length} ingredient${active.length === 1 ? '' : 's'}`}
      </button>
    </>
  );
}

function NeededLine({ recipe }) {
  return recipe.alsoNeeded.length > 0 ? (
    <div className="needed"><strong>Also needed:</strong> {recipe.alsoNeeded.join(', ')}</div>
  ) : (
    <div className="needed none">You have everything for this one.</div>
  );
}

function Meta({ recipe }) {
  const parts = [recipe.cuisine, recipe.totalMinutes ? `${recipe.totalMinutes} min` : null, `${recipe.servings} portions`].filter(Boolean);
  return <p className="meta">{parts.join(' · ')}</p>;
}

function SlotCard({ slot, minutes, onOpen, onRetry }) {
  if (slot.status === 'loading') {
    return (
      <div className="card" aria-busy="true">
        <div className="skeleton" style={{ height: 110, marginBottom: 0 }} aria-hidden="true" />
        <p className="small" style={{ margin: '10px 0 0' }}>Writing a recipe…</p>
      </div>
    );
  }
  if (slot.status === 'error') {
    return (
      <div className="card">
        <p style={{ margin: 0 }}>This recipe didn't come through. {slot.error}</p>
        <button type="button" className="btn" style={{ marginTop: 12 }} onClick={onRetry}>Try again</button>
      </div>
    );
  }
  const r = slot.recipe;
  return (
    <article className="card">
      <h2>{r.title}</h2>
      <Meta recipe={r} />
      {r.summary && <p style={{ margin: '8px 0 0', fontSize: 15 }}>{r.summary}</p>}
      {r.overTime && <div className="warn">Takes longer than your {minutes} minutes.</div>}
      <NeededLine recipe={r} />
      {r.notUsed?.length > 0 && <p className="small" style={{ margin: '0 0 10px' }}>Not used in this one: {r.notUsed.join(', ')}</p>}
      <button type="button" className="btn primary" onClick={() => onOpen(r)}>View recipe</button>
    </article>
  );
}

function Results({ slots, minutes, pantry, onOpen, onRetry, onAgain, onEdit }) {
  const loading = slots.some((s) => s.status === 'loading');
  return (
    <>
      <button type="button" className="btn" onClick={onEdit} style={{ marginBottom: 14 }}>← Edit ingredients</button>
      <h1>Your meal options</h1>
      <p className="lead">Pick the one that fits. Missing items are shown before you open a recipe.</p>
      <div role="status" className="sr-only">{loading ? 'Writing recipes…' : 'Recipes ready.'}</div>
      {slots.map((slot, i) => (
        <SlotCard key={i} slot={slot} minutes={minutes} onOpen={onOpen} onRetry={() => onRetry(i)} />
      ))}
      <div className="row">
        <button type="button" className="btn" onClick={onAgain} disabled={loading}>Show 2 different ones</button>
      </div>
      {!loading && (
        <div style={{ marginTop: 14 }}>
          <FeedbackLink
            label="Neither works? Tell me why"
            text={`Pantry to Plate feedback\nNeither recipe worked for me because: \nAnything confusing, slow or missing in the app: \n\nI had: ${pantry.join(', ')}\nRecipes shown: ${slots.filter((x) => x.status === 'ok').map((x) => x.recipe.title).join(' / ') || 'none'}`}
          />
        </div>
      )}
      <p className="small" style={{ marginTop: 16 }}>AI-generated from your ingredients. Check allergens and that meat and eggs are fully cooked.</p>
    </>
  );
}

function Recipe({ recipe, onBack, backLabel, saved, onSave }) {
  const isSaved = saved && saved.title === recipe.title && saved.savedAt === recipe.savedAt;
  return (
    <>
      <button type="button" className="btn" onClick={onBack} style={{ marginBottom: 14 }}>← {backLabel}</button>
      <h1>{recipe.title}</h1>
      <Meta recipe={recipe} />
      <NeededLine recipe={recipe} />

      <section className="card" aria-labelledby="cook-h">
        <h2 id="cook-h" style={{ marginBottom: 10 }}>Cook along</h2>
        <table className="cook">
          <thead>
            <tr><th scope="col">Add</th><th scope="col">Do this</th></tr>
          </thead>
          <tbody>
            {recipe.steps.map((s, i) => (
              <tr key={i}>
                <td className="adds">
                  {s.adds.length > 0 ? (
                    <ul>{s.adds.map((a, j) => <li key={j}>{a}</li>)}</ul>
                  ) : (
                    <span className="small">–</span>
                  )}
                </td>
                <td><strong>{i + 1}.</strong> {s.instruction}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <details className="card">
        <summary style={{ fontWeight: 600, cursor: 'pointer' }}>All ingredients ({recipe.ingredients.length})</summary>
        <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
          {recipe.ingredients.map((ing, i) => (
            <li key={i}>{[ing.quantity, ing.name].filter(Boolean).join(' ')}{ing.prep ? `, ${ing.prep}` : ''}</li>
          ))}
        </ul>
      </details>

      {isSaved ? (
        <p className="small" role="status">Saved on this device. Open it any time from "Saved meal".</p>
      ) : (
        <button type="button" className="btn primary block" onClick={() => onSave(recipe)}>
          {saved ? 'Replace saved meal with this one' : 'Save this recipe'}
        </button>
      )}

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="fb-h">
        <h3 id="fb-h">How was it?</h3>
        <p className="small" style={{ margin: '6px 0 12px' }}>One tap opens WhatsApp with a short message ready. Just fill in the blanks.</p>
        <FeedbackLink
          label="Send feedback on WhatsApp"
          text={`Pantry to Plate feedback\nRecipe: ${recipe.title}\nWill I cook it? (Yes / Maybe / No): \nThe recipe (good / OK / not for me): \nAnything confusing, slow or missing in the app: `}
        />
      </section>

      <p className="small" style={{ marginTop: 16 }}>AI-generated from your ingredients. Check allergens and that meat and eggs are fully cooked.</p>
    </>
  );
}

// ---------- App ----------
export default function Home() {
  const [screen, setScreen] = useState('landing');
  const [text, setText] = useState('');
  const [items, setItems] = useState([]);
  const [minutes, setMinutes] = useState(null);
  const [servings, setServings] = useState(2);
  const [parsedText, setParsedText] = useState('');
  const [cuisines, setCuisines] = useState([]);
  const [slots, setSlots] = useState([]);
  const [usedMinutes, setUsedMinutes] = useState(null);
  const [recipe, setRecipe] = useState(null);
  const [recipeFrom, setRecipeFrom] = useState('results');
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setSaved(readSaved()), []);

  // Keep the current list on this device, so going back or reloading doesn't lose it.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.text === 'string') setText(d.text);
        if (Array.isArray(d.items)) setItems(d.items);
        if (d.minutes !== undefined) setMinutes(d.minutes);
        if (d.servings) setServings(d.servings);
        if (Array.isArray(d.cuisines)) setCuisines(d.cuisines);
        if (typeof d.parsedText === 'string') setParsedText(d.parsedText);
      }
    } catch {}
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify({ text, items, minutes, servings, cuisines, parsedText }));
    } catch {}
  }, [restored, text, items, minutes, servings, cuisines, parsedText]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    setError('');
  }, [screen]);

  const review = async (description, isExample = false) => {
    if (isExample) setText(description);
    // Same description as last time: keep the list as the person left it.
    if (description.trim() === parsedText.trim() && items.length > 0) {
      setScreen('review');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await postJSON('/api/parse', { text: description });
      // Keep items the person added by hand and the ones they chose to skip.
      const skipped = new Set(items.filter((i) => !i.on).map((i) => i.name));
      const fresh = data.ingredients.map((name) => ({ name, on: !skipped.has(name) }));
      const added = items.filter((i) => i.added && !fresh.some((f) => f.name === i.name));
      setItems([...fresh, ...added].slice(0, 25));
      setMinutes(data.minutes);
      if (data.servings) setServings(data.servings);
      setCuisines(data.cuisines || []);
      setParsedText(description);
      setScreen('review');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const fetchSlot = async (i, payload) => {
    setSlots((prev) => prev.map((s, j) => (j === i ? { status: 'loading' } : s)));
    try {
      const data = await postJSON('/api/recipes', { ...payload, slot: i });
      setSlots((prev) => prev.map((s, j) => (j === i ? { status: 'ok', recipe: data.recipe } : s)));
    } catch (e) {
      setSlots((prev) => prev.map((s, j) => (j === i ? { status: 'error', error: e.message } : s)));
    }
  };

  const currentPayload = () => ({ ingredients: items.filter((i) => i.on).map((i) => i.name), minutes, servings, cuisines });

  const generate = () => {
    const payload = currentPayload();
    setError('');
    setUsedMinutes(minutes);
    setSlots([{ status: 'loading' }, { status: 'loading' }]);
    setScreen('results');
    fetchSlot(0, payload);
    fetchSlot(1, payload);
  };

  const save = (r) => {
    const entry = { ...r, savedAt: new Date().toISOString() };
    if (writeSaved(entry)) {
      setSaved(entry);
      setRecipe(entry);
    } else {
      setError('Could not save on this device.');
    }
  };

  return (
    <main>
      <div className="topbar">
        <button type="button" className="brand" onClick={() => setScreen('landing')} aria-label="Pantry to Plate, go to start">
          <img src="/icon.svg" alt="" width="32" height="32" className="brand-icon" />
          <span>Pantry to Plate</span>
        </button>
        {saved && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRecipe(saved);
              setRecipeFrom('saved');
              setScreen('recipe');
            }}
          >
            Saved meal
          </button>
        )}
      </div>

      {screen === 'landing' && <Landing text={text} setText={setText} onReview={review} busy={busy} error={error} />}

      {screen === 'review' && (
        <Review
          items={items}
          setItems={setItems}
          minutes={minutes}
          setMinutes={setMinutes}
          servings={servings}
          setServings={setServings}
          cuisines={cuisines}
          setCuisines={setCuisines}
          onBack={() => setScreen('landing')}
          onGenerate={generate}
          busy={busy}
          error={error}
        />
      )}

      {screen === 'results' && (
        <Results
          slots={slots}
          minutes={usedMinutes}
          pantry={items.filter((i) => i.on).map((i) => i.name)}
          onOpen={(r) => {
            setRecipe(r);
            setRecipeFrom('results');
            setScreen('recipe');
          }}
          onRetry={(i) => fetchSlot(i, currentPayload())}
          onAgain={generate}
          onEdit={() => setScreen('review')}
        />
      )}

      {screen === 'recipe' && recipe && (
        <Recipe
          recipe={recipe}
          saved={saved}
          onSave={save}
          backLabel={recipeFrom === 'results' && slots.length ? 'Back to options' : 'Back'}
          onBack={() => setScreen(recipeFrom === 'results' && slots.length ? 'results' : 'landing')}
        />
      )}
    </main>
  );
}
