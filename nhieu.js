// Đáp án nhiễu lấy từ cột Distractors_3 của Sheet: cặp phải tránh và cách chia dạng từ.

// Các cặp trong cột này mà đặt vào câu có thể cùng đúng (gần nghĩa, hoặc trái nghĩa nhưng câu vẫn xuôi).
// Muốn chặn thêm một cặp thì thêm "từ~từ" vào đây.
const CAM = new Set(`
adapt~alter discard~disregard discard~dismiss dislodge~displace avert~divert employ~exploit garner~glean halt~hamper implement~impose
induce~invoke intercept~intervene magnify~maximize muffle~stifle obscure~obstruct out-compete~outperform outstrip~outwit reinstate~reintroduce
reinforce~restore replay~reproduce reinvigorate~rekindle spawn~spur subsidise~sustain unearth~uproot estimate~evaluate accumulate~acquire
attain~sustain contradict~counteract secrete~seep
constantly~steadily instantaneously~spontaneously instantaneously~simultaneously simultaneously~spontaneously rigorously~vigorously
substantially~subtly exclusively~extensively
acclaim~accolade accumulation~acquisition accessibility~affordability adaptation~alteration burial~ritual conservation~preservation
creativity~curiosity diversity~variety disregard~distaste disruption~distraction downfall~downturn downfall~pitfall validity~viability
enhancement~refinement estimation~evaluation excavation~extraction fraction~fragment hull~husk indicator~predictor modification~mutation
parasite~pathogen perception~perspective precaution~protection preservation~protection predator~prey depression~recession
recollection~retention substitute~supplement upheaval~uprising variable~variant vehicle~vessel inclination~incline
astounding~groundbreaking beneficial~crucial crucial~substantial collaborative~collective
consistent~constant collective~cumulative decisive~definitive disjointed~disordered enduring~recurring enthralling~tantalising
excessive~extensive exceptional~extraordinary extensive~extraordinary explicit~implicit feasible~plausible fundamental~vital
exclusive~inclusive instrumental~integral forthcoming~looming neurological~physiological painstaking~pioneering monumental~pivotal
prevalent~prominent prehistoric~primitive relentless~ruthless reluctant~resistant repetitious~tedious simultaneous~spontaneous
sole~solitary undeniable~undisputed unprofitable~unsustainable dystopian~utopian accomplished~distinguished
impose~pose abandon~ban abolish~diminish accelerate~aggravate accelerate~exacerbate accelerate~facilitate amplify~quantify assess~process
deplete~deploy diminish~dismiss discourage~disrupt disprove~disregard eliminate~estimate eliminate~evaluate embody~embrace enforce~reinforce
exhaust~exploit deter~foster implement~integrate integrate~interpret magnify~modify maximize~minimise preserve~process rectify~verify
retain~reveal reverse~revise cultivate~stimulate tackle~trigger alter~trigger undermine~underpin underlie~undermine commission~compile
decipher~devise
emergence~persistence ancestor~predator adaptation~automation alteration~automation circumstance~coincidence collapse~collision
compartment~component concentration~contamination conservation~consumption disaster~disruption flexibility~stability distraction~frustration
collaborator~contemporary contemporary~counterpart conservationist~ecologist pest~pesticide
abundant~dominant harsh~hazardous adaptable~portable aggressive~excessive aggressive~passive compelling~comprehensive considerable~consistent
considerable~constant constructive~destructive detrimental~instrumental ecological~radical fundamental~influential inclusive~innovative
innovative~interactive negligible~tangible objective~selective substantial~superior
modify~update substantial~sustainable climatic~erratic reconcile~rectify
`.trim().split(/\s+/).concat(['carbon emission~carbon footprint', 'life cycle~life expectancy', 'phase out~roll out', 'pave the way~set the stage',
  'cast doubt on~shed light on', 'aligned with~comply with', 'fend off~take the edge off', 'pay off~take off', 'rule out~weigh up']));
export const clash = (a, b) => CAM.has([a, b].map(x => x.toLowerCase()).sort().join('~'));

// Danh từ không dùng số nhiều: chỗ trống cần số nhiều thì ưu tiên từ khác trong cột
const MASS = new Set(`abundance accommodation acidification activation adrenaline advent aftermath atrophy automation biodiversity bleaching boarding bronze
buoyancy captivity charcoal congestion conservation consumption contamination continuity cultivation degradation dementia deprivation desalination detriment
diffusion discrimination disregard distaste diversity dominance drainage dynamite emergence empathy enforcement entangling envy exhaustion extinction
exuberance fallibility fasting fermentation finesse flexibility foliage glare guilt humility hysteria ignorance inaccessibility incubation integration
laziness legislation literacy marginalisation maximisation mediocrity mileage mining misconduct mobility morale mortality neuroscience numeracy obesity
outreach ownership perspiration phenology poaching pottery predation preservation prestige productivity propulsion prosperity rainfall realism regeneration
replenishment resuscitation retention salinity sanitation scarcity senescence serendipity servicing shrapnel smelting stability starvation subsistence
subsoil sustainability timber topspin transparency tuberculosis unrest vandalism ventilation waste wellbeing wilderness precision moderation excitement mentality validity outset labour`.split(/\s+/).concat(['artificial light', 'cheap credit', 'climate mitigation', 'coastal erosion',
  'cognitive dissonance', 'collateral damage', 'common ground', 'conventional wisdom', 'critical acclaim', 'cultural heritage', 'deliberate practice', 'economic output', 'habitat destruction',
  'habitat modification', 'harmonious coexistence', 'heat loss', 'human error', 'intensive farming', 'lingua franca', 'moral authority', 'radiocarbon dating', 'return on investment', 'rotary motion',
  'rugged terrain', 'structural diversity', 'thermal expansion', 'thermal stress', 'adipose tissue', 'aesthetic appeal', 'vast majority', 'gross domestic product', 'diminishing returns']));
export const countable = l => !MASS.has(l.toLowerCase());
const PLURAL = { criterion: 'criteria', phenomenon: 'phenomena', stimulus: 'stimuli', millennium: 'millennia', ox: 'oxen', reindeer: 'reindeer', prey: 'prey' };

const PAST = { be: ['was', 'been'], beg: ['begged'], cast: ['cast'], do: ['did', 'done'], fall: ['fell', 'fallen'], forecast: ['forecast'], get: ['got'], give: ['gave', 'given'],
  keep: ['kept'], make: ['made'], offset: ['offset'], pay: ['paid'], seek: ['sought'], set: ['set'], shed: ['shed'], split: ['split'], spring: ['sprang', 'sprung'],
  take: ['took', 'taken'], undergo: ['underwent', 'undergone'], underlie: ['underlay', 'underlain'], undertake: ['undertook', 'undertaken'],
  withdraw: ['withdrew', 'withdrawn'], withstand: ['withstood'], bind: ['bound'] };
const TWICE = new Set(`ban beg confer deter dub embed emit enrol excel expel extol fret fuel get infer instil offset outstrip outwit pin plug propel retro-fit retrofit
scrap set shed split spur stem transmit underpin unravel`.split(/\s+/));
const es = w => /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : w + 's';
export function plural(w) { return PLURAL[w.toLowerCase()] ?? (/[^i]sis$/.test(w) || /(hypothe|diagno|analy|paraly)sis$/.test(w) ? w.slice(0, -2) + 'es' : es(w)); }
export function verb(w, form, perfect = false) {
  const k = w.toLowerCase(), stem = TWICE.has(k) ? w + w.at(-1) : /ic$/.test(w) ? w + 'k' : w;
  if (form === 's') return { be: 'is', do: 'does', undergo: 'undergoes' }[k] ?? es(w);
  if (form === 'ing') return k === 'be' ? 'being' : /ie$/.test(w) ? w.slice(0, -2) + 'ying' : stem === w && /[^eoy]e$/.test(w) ? w.slice(0, -1) + 'ing' : stem + 'ing';
  if (form === 'ed') return PAST[k] ? PAST[k][perfect ? 1 : 0] ?? PAST[k][0] : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ied' : /e$/.test(w) ? w + 'd' : stem + 'ed';
  return w;
}

// Cụm từ: động từ + ..., danh từ, hay loại khác (tính từ, giới từ)
const V1 = new Set(`abide account agitate attribute avail be beg cast cater clamour coincide comply conceive conjure cope delve derive detract devote dispose do embark
fade fall fend field fuel gather get give jump keep live lock make manifest pass pave pay phase pin plug prey race reap remain resort roll rule scratch seek
set shed spare spring steer stem stumble take teem thaw thrash trawl venture weigh`.split(/\s+/));
const OTHER = /^(a matter|aligned|at|beyond|confined|contrary|critically|devoid|diametrically|directly|environmentally|few|from|fundamentally|in|laden|maintenance|mutually|on|prone|readily|sparsely|the jury)\b/i;
export const kind = l => V1.has(l.toLowerCase().split(' ')[0]) ? 'v' : OTHER.test(l) ? 'x' : 'n';
export function phraseForm(lemma, surface) {
  const k = kind(lemma), a = lemma.toLowerCase().split(' ')[0], b = surface.toLowerCase().split(' ')[0];
  if (k === 'n') return /[^s]s$/.test(surface) && !/s$/.test(lemma) ? 's' : 'base';
  return k !== 'v' || a === b ? 'base' : ['s', 'ing', 'ed'].find(f => verb(a, f) === b || verb(a, f, true) === b) ?? 'base';
}
export function phrase(lemma, form, perfect) {
  const l = lemma.replace(/\b(some)?one's\b/g, 'their').replace(/\boneself\b/g, 'themselves'), [a, ...rest] = l.split(' ');
  if (kind(lemma) === 'v') return [verb(a, form, perfect), ...rest].join(' ');
  if (form !== 's' || kind(lemma) !== 'n' || /s$/.test(l)) return l;
  const of = l.indexOf(' of '); // symbol of status -> symbols of status
  return of > 0 ? plural(l.slice(0, of)) + l.slice(of) : plural(l);
}
