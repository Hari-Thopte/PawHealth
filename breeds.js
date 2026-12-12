// Breed-specific baseline database for dogs and cats
export const BREED_BASELINES = {
  // Dogs
  'golden-retriever': {
    name: 'Golden Retriever',
    species: 'Dog',
    usualActivity: 8500,
    weightRange: '25 - 34 kg',
    lifeStageAgeSenior: 8,
    postureBaseline: 'Level backline with steady, symmetrical four-beat gait',
    vulnerabilities: [
      'Hip & elbow dysplasia (monitor for morning stiffness or reluctance to climb)',
      'Subaortic stenosis & cardiac changes (watch for exercise fatigue)',
      'Osteoarthritis in senior years (monitor gait asymmetry)'
    ],
    restRespiratoryRate: '15 - 30 breaths/min',
    discomfortCues: 'Low tail carriage, reluctance to put weight on hind limbs, slow rising after rest.'
  },
  'labrador-retriever': {
    name: 'Labrador Retriever',
    species: 'Dog',
    usualActivity: 8800,
    weightRange: '27 - 36 kg',
    lifeStageAgeSenior: 8,
    postureBaseline: 'Strong athletic posture, active tail wagging, rhythmic trot',
    vulnerabilities: [
      'Cranial cruciate ligament (CCL) sprain/tear',
      'Hip dysplasia and elbow incongruency',
      'Weight gain affecting joint load'
    ],
    restRespiratoryRate: '15 - 30 breaths/min',
    discomfortCues: 'Hesitation before jumping into vehicle or couch, licking carpals/hock joints.'
  },
  'french-bulldog': {
    name: 'French Bulldog',
    species: 'Dog',
    usualActivity: 4500,
    weightRange: '9 - 13 kg',
    lifeStageAgeSenior: 9,
    postureBaseline: 'Compact cobby stance, slight natural roach back',
    vulnerabilities: [
      'Brachycephalic Obstructive Airway Syndrome (BOAS - watch heavy panting/snorting)',
      'Intervertebral Disc Disease (IVDD - watch for arched spine or trembling)',
      'Patellar luxation'
    ],
    restRespiratoryRate: '18 - 32 breaths/min',
    discomfortCues: 'Arched back (kyphosis), refusal to turn neck, labored abdominal breathing.'
  },
  'german-shepherd': {
    name: 'German Shepherd',
    species: 'Dog',
    usualActivity: 9200,
    weightRange: '28 - 40 kg',
    lifeStageAgeSenior: 7,
    postureBaseline: 'Angulated hindquarters with sweeping ground-covering trot',
    vulnerabilities: [
      'Degenerative myelopathy (hind limb scuffing / knuckle-under)',
      'Hip and lumbosacral stenosis',
      'Gastric dilatation-volvulus (GDV)'
    ],
    restRespiratoryRate: '15 - 28 breaths/min',
    discomfortCues: 'Wobbly hind limb placement, toenails scraping ground, difficulty rising.'
  },
  'corgi': {
    name: 'Pembroke Welsh Corgi',
    species: 'Dog',
    usualActivity: 6800,
    weightRange: '10 - 14 kg',
    lifeStageAgeSenior: 9,
    postureBaseline: 'Chondrodysplastic build, low center of gravity, steady trot',
    vulnerabilities: [
      'IVDD (back strain due to elongated spine)',
      'Hip dysplasia and elbow arthrosis',
      'Obesity-related spine compression'
    ],
    restRespiratoryRate: '16 - 30 breaths/min',
    discomfortCues: 'Reluctance to climb steps, hunching back, vocalizing when picked up under belly.'
  },
  'poodle': {
    name: 'Poodle (Standard / Miniature)',
    species: 'Dog',
    usualActivity: 7500,
    weightRange: '7 - 25 kg',
    lifeStageAgeSenior: 9,
    postureBaseline: 'Proud upright head carriage, springy light-footed gait',
    vulnerabilities: [
      'Patellar luxation (miniature)',
      'Addison’s disease (hypoadrenocorticism - subtle lethargy)',
      'Bloat / GDV (standard)'
    ],
    restRespiratoryRate: '16 - 28 breaths/min',
    discomfortCues: 'Intermittent hopping step on rear leg, sudden drops in stamina.'
  },
  'beagle': {
    name: 'Beagle',
    species: 'Dog',
    usualActivity: 7200,
    weightRange: '9 - 14 kg',
    lifeStageAgeSenior: 9,
    postureBaseline: 'Ground-focused posture, steady rhythmic pace, active tail feather',
    vulnerabilities: [
      'Intervertebral disc disease (cervical spine pain)',
      'Epilepsy & idiopathic vestibular syndrome',
      'Hypothyroidism'
    ],
    restRespiratoryRate: '16 - 30 breaths/min',
    discomfortCues: 'Rigid neck held low, guarded belly, reluctance to tilt head upward.'
  },
  'chihuahua': {
    name: 'Chihuahua',
    species: 'Dog',
    usualActivity: 3800,
    weightRange: '1.5 - 3.5 kg',
    lifeStageAgeSenior: 10,
    postureBaseline: 'Alert upright stance, quick delicate strides',
    vulnerabilities: [
      'Tracheal collapse (honking cough with excitement)',
      'Medial patellar luxation',
      'Dental disease & periodontal discomfort'
    ],
    restRespiratoryRate: '20 - 35 breaths/min',
    discomfortCues: 'Trembling beyond normal excitement, holding one rear leg aloft during walking.'
  },
  'mixed-dog': {
    name: 'Mixed Breed / Other Dog',
    species: 'Dog',
    usualActivity: 7000,
    weightRange: '12 - 25 kg',
    lifeStageAgeSenior: 9,
    postureBaseline: 'Balanced posture suited to individual conformation',
    vulnerabilities: [
      'Osteoarthritis in mature years',
      'Dental tartar & gingival tenderness',
      'Dietary sensitivity'
    ],
    restRespiratoryRate: '15 - 30 breaths/min',
    discomfortCues: 'Altered play drive, shifting weight when standing, slower morning greeting.'
  },

  // Cats
  'persian': {
    name: 'Persian',
    species: 'Cat',
    usualActivity: 3400,
    weightRange: '3.2 - 5.5 kg',
    lifeStageAgeSenior: 10,
    postureBaseline: 'Low-slung cobby body, deliberate quiet stride, prolonged resting bouts',
    vulnerabilities: [
      'Polycystic Kidney Disease (PKD - watch for water intake changes)',
      'Brachycephalic ocular discharge & respiratory noise',
      'Hair matting causing cutaneous discomfort'
    ],
    restRespiratoryRate: '20 - 30 breaths/min',
    discomfortCues: 'FGS signs: orbital tightening (squinting), ears held horizontally, reluctance to groom.'
  },
  'domestic-shorthair': {
    name: 'Domestic Shorthair',
    species: 'Cat',
    usualActivity: 4600,
    weightRange: '3.5 - 5.8 kg',
    lifeStageAgeSenior: 11,
    postureBaseline: 'Agile, flexible spine, silent balanced stalking posture',
    vulnerabilities: [
      'Feline Lower Urinary Tract Disease (FLUTD - straining/frequent litter visits)',
      'Feline degenerative joint disease / arthritis (subtle jumping hesitation)',
      'Chronic kidney disease in seniors'
    ],
    restRespiratoryRate: '20 - 30 breaths/min',
    discomfortCues: 'Hesitation before jumping onto favorite counter, resting in "meatloaf" hunched posture.'
  },
  'maine-coon': {
    name: 'Maine Coon',
    species: 'Cat',
    usualActivity: 5200,
    weightRange: '5.5 - 9.5 kg',
    lifeStageAgeSenior: 9,
    postureBaseline: 'Long muscular body, broad chest, confident fluid movements',
    vulnerabilities: [
      'Hypertrophic Cardiomyopathy (HCM - watch for breathlessness)',
      'Hip dysplasia (common in large cat breeds)',
      'Spinal muscular atrophy'
    ],
    restRespiratoryRate: '18 - 28 breaths/min',
    discomfortCues: 'Taking intermediate steps instead of single leap, resting with paws tucked stiffly.'
  },
  'siamese': {
    name: 'Siamese',
    species: 'Cat',
    usualActivity: 5400,
    weightRange: '3.0 - 4.8 kg',
    lifeStageAgeSenior: 11,
    postureBaseline: 'Tubular slender physique, high alert posture, active vocalization',
    vulnerabilities: [
      'Asthma and bronchial disease (crouching with neck extended while coughing)',
      'Progressive retinal atrophy',
      'Amyloidosis'
    ],
    restRespiratoryRate: '20 - 30 breaths/min',
    discomfortCues: 'Changes in signature vocal tone, crouching low with neck horizontal.'
  },
  'bengal': {
    name: 'Bengal',
    species: 'Cat',
    usualActivity: 6500,
    weightRange: '4.0 - 7.0 kg',
    lifeStageAgeSenior: 10,
    postureBaseline: 'Wild athletic carriage, muscular crouch, powerful propulsion',
    vulnerabilities: [
      'Pyruvate kinase deficiency',
      'Patellar luxation',
      'Hypertrophic cardiomyopathy'
    ],
    restRespiratoryRate: '20 - 30 breaths/min',
    discomfortCues: 'Drop in climbing frequency, hiding rather than perching up high.'
  },
  'ragdoll': {
    name: 'Ragdoll',
    species: 'Cat',
    usualActivity: 3600,
    weightRange: '4.5 - 8.0 kg',
    lifeStageAgeSenior: 10,
    postureBaseline: 'Placid relaxed posture, soft footing, gentle resting positions',
    vulnerabilities: [
      'Hypertrophic cardiomyopathy (HCM)',
      'Bladder stones (urolithiasis)',
      'Joint stiffness due to large frame'
    ],
    restRespiratoryRate: '20 - 30 breaths/min',
    discomfortCues: 'Reluctance to be touched on hips or lumbar spine, reduced interest in interaction.'
  },
  'mixed-cat': {
    name: 'Mixed Breed / Other Cat',
    species: 'Cat',
    usualActivity: 4200,
    weightRange: '3.5 - 5.5 kg',
    lifeStageAgeSenior: 10,
    postureBaseline: 'Fluid, agile stalking posture with balanced tail alignment',
    vulnerabilities: [
      'Dental resorptive lesions (FORLs - watch chewing on one side)',
      'Renal insufficiency in mature years',
      'Subtle spinal osteoarthritis'
    ],
    restRespiratoryRate: '20 - 30 breaths/min',
    discomfortCues: 'Flattened whiskers, eyes half-closed when awake, coat looking unkept around lower back.'
  }
};

export function getBreedData(breedKey, species = 'Dog') {
  const fallbackKey = String(species || '').toLowerCase() === 'cat' ? 'mixed-cat' : 'mixed-dog';
  if (!breedKey) return BREED_BASELINES[fallbackKey];
  const normalized = breedKey.toLowerCase().replace(/[\s_]+/g, '-');
  return BREED_BASELINES[normalized] || BREED_BASELINES[fallbackKey];
}

export function getAllBreeds(species = null) {
  const entries = Object.entries(BREED_BASELINES);
  if (!species) return entries;
  return entries.filter(([_, b]) => b.species.toLowerCase() === species.toLowerCase());
}
