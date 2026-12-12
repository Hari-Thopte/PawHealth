// Gemini Vision LLM Client with Header-based Auth, Configurable Model, Proxy, and Non-Pet Filtering
import { analyzeImagePixels } from './vision.js';

export async function runGeminiVisionAnalysis(canvas, apiKey, pet, proxyUrl = '', model = 'gemini-3.7-flash') {
  const base64Data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];

  const prompt = `You are analyzing an owner check-in image. The saved profile says this pet is a ${pet.species}, but that profile is context only: inspect the image pixels and do not use the saved breed (${pet.breedDisplay || pet.breed}) as evidence for breed identification. Estimate the visible dog's or cat's breed from appearance. Breed guesses are uncertain, especially for mixed breeds; prefer "Mixed breed / uncertain" over a confident unsupported guess. If the image is clearly not the profile species, say so in detectedSubject.

FIRST: Determine if the image actually contains a dog, cat, or pet animal.
If the image shows a person (e.g. person weaving, cooking, portrait), an object, scenery, or an empty room without a pet:
You MUST set "isPetDetected": false, and describe the detected non-pet subject in "detectedSubject".

Return ONLY valid JSON matching this exact schema:
{
  "isPetDetected": <true or false>,
  "detectedSubject": "<description of subject in image, e.g. 'person weaving', 'dog resting', 'furniture'>",
  "breedEstimate": "<visual breed estimate for the animal in the pixels, or 'Mixed breed / uncertain'>",
  "breedConfidence": <number between 0 and 100>,
  "confidenceScore": <number between 10 and 98>,
  "illnessRisk": <number between 5 and 90>,
  "painScore": <number between 5 and 90>,
  "activityScore": <number between 30 and 98>,
  "posture": "<short phrase like 'Mild spinal arching' or 'Typical balanced stance'>",
  "reasons": ["<reason 1 with prefix ✓ or ⌁ or ↘>", "<reason 2>", "<reason 3>"],
  "clinicalNotes": "<2-sentence explanation of what is observed and what the owner should monitor>"
}`;

  const selectedModel = model && model.trim() ? model.trim() : 'gemini-3.7-flash';
  let targetUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent`;
  const headers = { 'Content-Type': 'application/json' };

  if (proxyUrl && proxyUrl.trim()) {
    targetUrl = proxyUrl.trim();
  }

  if (apiKey) {
    headers['x-goog-api-key'] = apiKey.trim();
  }

  const response = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: 'image/jpeg',
                data: base64Data
              }
            }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Gemini Vision API error (${response.status}): ${errorBody}`);
  }

  const json = await response.json();
  const textOutput = json.candidates?.[0]?.content?.parts?.[0]?.text || '';

  const jsonMatch = textOutput.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Gemini response did not contain expected JSON format');
  }

  const parsed = JSON.parse(jsonMatch[0]);

  if (parsed.isPetDetected === false) {
    return {
      isAnimalDetected: false,
      detectedSubject: parsed.detectedSubject || 'Non-pet subject detected',
      confidenceScore: parsed.confidenceScore || 20,
      confidenceLevel: 'LOW',
      backgroundClutterDetected: false,
      risk: pet.risk,
      pain: pet.pain,
      activity: pet.activity,
      postureSummary: 'No animal detected',
      reasons: [
        `✗ Vision AI detected: ${parsed.detectedSubject || 'Non-pet subject'}`,
        '✗ No pet posture or gait cues can be measured',
        '💡 Please upload a clear photo or video of your dog or cat.'
      ],
      metrics: {
        spineAngleDeg: 0,
        kyphosisIndex: 0,
        stanceSymmetryPct: 0,
        headCarriageDeg: 0,
        grimaceIndicator: 0
      },
      keypoints: {
        nose: { x: 0, y: 0 },
        earLeft: { x: 0, y: 0 },
        earRight: { x: 0, y: 0 },
        neck: { x: 0, y: 0 },
        spineMid: { x: 0, y: 0 },
        pelvis: { x: 0, y: 0 },
        frontPaw: { x: 0, y: 0 },
        hindPaw: { x: 0, y: 0 },
        cog: { x: 0, y: 0 }
      },
      bbox: { x: 0, y: 0, width: 0, height: 0 },
      mode: 'vision-llm',
      rawExplanation: parsed.clinicalNotes || `No animal detected. The uploaded photo appears to show ${parsed.detectedSubject}.`,
      error: 'NO_ANIMAL_DETECTED'
    };
  }

  const breedEstimate = typeof parsed.breedEstimate === 'string' && parsed.breedEstimate.trim()
    ? parsed.breedEstimate.trim()
    : 'Mixed breed / uncertain';
  const breedConfidence = Math.max(0, Math.min(100, Number(parsed.breedConfidence) || 0));

  const localCV = analyzeImagePixels(canvas, pet);

  return {
    isAnimalDetected: true,
    detectedSubject: parsed.detectedSubject || pet.species,
    breedEstimate,
    breedConfidence,
    confidenceScore: parsed.confidenceScore || localCV.confidenceScore,
    confidenceLevel: (parsed.confidenceScore || localCV.confidenceScore) >= 78 ? 'HIGH' : (parsed.confidenceScore || localCV.confidenceScore) >= 55 ? 'MODERATE' : 'LOW',
    backgroundClutterDetected: localCV.backgroundClutterDetected,
    risk: parsed.illnessRisk || localCV.risk,
    pain: parsed.painScore || localCV.pain,
    activity: parsed.activityScore || localCV.activity,
    postureSummary: parsed.posture || localCV.postureSummary,
    reasons: parsed.reasons && parsed.reasons.length > 0 ? parsed.reasons : localCV.reasons,
    metrics: localCV.metrics,
    keypoints: localCV.keypoints,
    bbox: localCV.bbox,
    mode: 'vision-llm',
    rawExplanation: parsed.clinicalNotes || localCV.rawExplanation
  };
}
