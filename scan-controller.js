// Scan Controller Module: Media capture, Computer Vision execution, HUD overlay, Animal Validation
import { loadPets, savePet, loadSettings, saveSettings, addSymptom, addPhotoSnapshot, scrubApiKeyFromLocalStorage } from './storage.js';
import {
  extractCanvasFromMedia,
  analyzeImagePixels,
  analyzeVideoFrames,
  renderBiomechanicsOverlay,
  runGeminiVisionAnalysis
} from './vision.js';

export class ScanController {
  constructor(state, showToast, onScanComplete) {
    this.state = state;
    this.showToast = showToast;
    this.onScanComplete = onScanComplete;

    this.modal = document.querySelector('.scan-modal');
    this.modalTitle = this.modal?.querySelector('#scan-title');
    this.modalCopy = this.modal?.querySelector('.modal-card > p');
    this.originalModalTitle = this.modalTitle ? this.modalTitle.textContent : '';
    this.originalModalCopy = this.modalCopy ? this.modalCopy.textContent : '';

    this.mediaChoiceButtons = [...(this.modal?.querySelectorAll('[data-input]') || [])];
    this.photoInput = this.modal?.querySelector('#photo-upload');
    this.videoInput = this.modal?.querySelector('#video-upload');
    this.mediaStage = this.modal?.querySelector('.media-stage');
    this.uploadOptions = this.modal?.querySelector('.upload-options');
    this.previewImage = this.modal?.querySelector('.media-preview img');
    this.previewVideo = this.modal?.querySelector('.media-preview video');
    this.previewCanvas = this.modal?.querySelector('.media-preview canvas');
    this.mediaKind = this.modal?.querySelector('[data-media-kind]');
    this.mediaName = this.modal?.querySelector('[data-media-name]');
    this.mediaMeta = this.modal?.querySelector('[data-media-meta]');
    this.captureButton = this.modal?.querySelector('[data-capture-frame]');
    this.analyzeButton = this.modal?.querySelector('[data-analyze-media]');
    this.replaceButton = this.modal?.querySelector('[data-replace-media]');
    this.mediaError = this.modal?.querySelector('.media-error');
    this.toggleHudBtn = this.modal?.querySelector('[data-toggle-hud]');
    this.geminiKeyInput = this.modal?.querySelector('#gemini-key-input');
    this.geminiModelSelect = this.modal?.querySelector('#gemini-model-select');
    this.proxyUrlInput = this.modal?.querySelector('#proxy-url-input');

    // Pet Verification Gate elements
    this.petConfirmRow = this.modal?.querySelector('[data-pet-confirm-row]');
    this.petConfirmCheck = this.modal?.querySelector('#pet-confirm-check');
    this.petConfirmNameEls = this.modal?.querySelectorAll('[data-confirm-pet-name]') || [];
    this.btnConfirmIsPet = this.modal?.querySelector('#btn-confirm-is-pet');
    this.btnConfirmNotPet = this.modal?.querySelector('#btn-confirm-not-pet');

    this.cvResultsCard = this.modal?.querySelector('[data-cv-results]');
    this.noAnimalAlertCard = this.modal?.querySelector('[data-no-animal-alert]');

    this.selectedMedia = null;
    this.previewUrl = '';
    this.cameraStream = null;

    // Strict in-memory-only key (never in localStorage)
    this.sessionApiKey = '';
    this.isPetConfirmed = false;

    // Scrub any legacy keys immediately
    scrubApiKeyFromLocalStorage();

    this.initEventListeners();
  }

  initEventListeners() {
    // Gemini key input — memory only, NEVER stored in localStorage
    if (this.geminiKeyInput) {
      this.geminiKeyInput.value = '';
      this.geminiKeyInput.addEventListener('input', () => {
        this.sessionApiKey = this.geminiKeyInput.value.trim();
        this._updatePetConfirmVisibility();
      });
      this.geminiKeyInput.addEventListener('change', () => {
        this.sessionApiKey = this.geminiKeyInput.value.trim();
        // Actively ensure localStorage never contains the API key
        scrubApiKeyFromLocalStorage();
      });
    }

    // Configurable Gemini Model selection (persisted safely to localStorage)
    if (this.geminiModelSelect) {
      const settings = loadSettings();
      this.geminiModelSelect.value = settings.geminiModel || 'gemini-3.7-flash';
      this.geminiModelSelect.addEventListener('change', () => {
        saveSettings({
          ...loadSettings(),
          geminiModel: this.geminiModelSelect.value
        });
      });
    }

    // Load and persist proxy URL (non-sensitive endpoint — stored in localStorage)
    if (this.proxyUrlInput) {
      const settings = loadSettings();
      this.proxyUrlInput.value = settings.proxyUrl || '';
      this.proxyUrlInput.addEventListener('change', () => {
        saveSettings({ ...loadSettings(), proxyUrl: this.proxyUrlInput.value.trim() });
      });
    }

    // Toggle HUD button
    if (this.toggleHudBtn) {
      this.toggleHudBtn.addEventListener('click', () => {
        this.state.showVisionHud = !this.state.showVisionHud;
        this.toggleHudBtn.classList.toggle('active', this.state.showVisionHud);
        this.toggleHudBtn.innerHTML = `<span>👁</span> Vision Skeleton HUD: <strong>${this.state.showVisionHud ? 'ON' : 'OFF'}</strong>`;
        if (this.state.latestVisionResult && this.previewCanvas && !this.previewCanvas.hidden) {
          if (this.selectedMedia && this.selectedMedia.file) {
            const img = new Image();
            img.src = this.previewUrl;
            img.onload = () => {
              extractCanvasFromMedia(img, this.previewCanvas);
              if (this.state.showVisionHud && this.state.latestVisionResult.isAnimalDetected) {
                renderBiomechanicsOverlay(this.previewCanvas, this.state.latestVisionResult);
              }
            };
          }
        }
      });
    }

    // Pet Verification Gate Button Listeners — Treat the confirmation as the real protection
    if (this.btnConfirmIsPet) {
      this.btnConfirmIsPet.addEventListener('click', () => {
        this.isPetConfirmed = true;
        this.btnConfirmIsPet.classList.add('active');
        if (this.btnConfirmNotPet) this.btnConfirmNotPet.classList.remove('active');
        if (this.petConfirmCheck) this.petConfirmCheck.checked = true;

        if (this.analyzeButton) {
          this.analyzeButton.disabled = false;
          this.analyzeButton.innerHTML = 'Run Vision Analysis <span>→</span>';
        }
        if (this.noAnimalAlertCard) this.noAnimalAlertCard.hidden = true;
        this.setMediaError('');
      });
    }

    if (this.btnConfirmNotPet) {
      this.btnConfirmNotPet.addEventListener('click', () => {
        this.isPetConfirmed = false;
        this.btnConfirmNotPet.classList.add('active');
        if (this.btnConfirmIsPet) this.btnConfirmIsPet.classList.remove('active');
        if (this.petConfirmCheck) this.petConfirmCheck.checked = false;

        if (this.analyzeButton) {
          this.analyzeButton.disabled = true;
          this.analyzeButton.innerHTML = '⚠️ Analysis Blocked (Non-Pet)';
        }

        const pets = loadPets();
        const currentPet = pets[this.state.activePet];
        const petName = currentPet ? currentPet.name : 'your pet';

        if (this.noAnimalAlertCard) {
          this.noAnimalAlertCard.hidden = false;
          const subjectEl = this.noAnimalAlertCard.querySelector('[data-detected-subject]');
          if (subjectEl) subjectEl.textContent = 'Non-pet subject (person, weaving, or craft indicated)';
          const reasonEl = this.noAnimalAlertCard.querySelector('[data-no-animal-desc]');
          if (reasonEl) {
            reasonEl.textContent = `You verified this image is a person or non-pet subject. PawHealth requires an image of ${petName} to monitor posture. ${petName}'s wellness baseline is protected.`;
          }
        }
        if (this.cvResultsCard) this.cvResultsCard.hidden = true;
        this.showToast('Non-pet image — baseline protected');
      });
    }

    this.mediaChoiceButtons.forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.input === 'photo' && this.photoInput) this.photoInput.click();
        if (button.dataset.input === 'video' && this.videoInput) this.videoInput.click();
        if (button.dataset.input === 'live') this.startCamera();
      });
    });

    if (this.photoInput) this.photoInput.addEventListener('change', () => this.selectPhoto(this.photoInput.files[0]));
    if (this.videoInput) this.videoInput.addEventListener('change', () => this.selectVideo(this.videoInput.files[0]));
    if (this.captureButton) this.captureButton.addEventListener('click', () => this.captureCameraFrame());
    if (this.analyzeButton) this.analyzeButton.addEventListener('click', () => this.analyzeSelectedMedia());
    if (this.replaceButton) this.replaceButton.addEventListener('click', () => this.cleanupMedia());

    document.querySelector('.scan-button')?.addEventListener('click', () => this.openModal());
    this.modal?.querySelector('.modal-close')?.addEventListener('click', () => this.closeModal());
    this.modal?.querySelector('.modal-backdrop')?.addEventListener('click', () => this.closeModal());
  }

  readableSize(bytes) {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  setMediaError(message = '') {
    if (this.mediaError) {
      this.mediaError.textContent = message;
      this.mediaError.hidden = !message;
    }
  }

  stopCamera() {
    if (this.cameraStream) this.cameraStream.getTracks().forEach((track) => track.stop());
    this.cameraStream = null;
    if (this.previewVideo) this.previewVideo.srcObject = null;
  }

  cleanupMedia() {
    this.stopCamera();
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = '';
    this.selectedMedia = null;
    this.state.latestVisionResult = null;
    this.isPetConfirmed = false;

    if (this.previewImage) {
      this.previewImage.removeAttribute('src');
      this.previewImage.hidden = true;
    }
    if (this.previewVideo) {
      this.previewVideo.pause();
      this.previewVideo.removeAttribute('src');
      this.previewVideo.load();
      this.previewVideo.hidden = true;
    }
    if (this.previewCanvas) {
      this.previewCanvas.hidden = true;
    }
    if (this.captureButton) this.captureButton.hidden = true;
    if (this.analyzeButton) {
      this.analyzeButton.disabled = true;
      this.analyzeButton.innerHTML = '⚠️ Verify Pet Above to Analyze';
    }
    if (this.replaceButton) this.replaceButton.disabled = false;
    if (this.mediaStage) {
      this.mediaStage.classList.remove('is-processing');
      this.mediaStage.hidden = true;
    }
    if (this.uploadOptions) this.uploadOptions.hidden = false;
    if (this.photoInput) this.photoInput.value = '';
    if (this.videoInput) this.videoInput.value = '';
    if (this.cvResultsCard) this.cvResultsCard.hidden = true;
    if (this.noAnimalAlertCard) this.noAnimalAlertCard.hidden = true;

    if (this.petConfirmRow) this.petConfirmRow.hidden = true;
    if (this.petConfirmCheck) this.petConfirmCheck.checked = false;
    if (this.btnConfirmIsPet) this.btnConfirmIsPet.classList.remove('active');
    if (this.btnConfirmNotPet) this.btnConfirmNotPet.classList.remove('active');

    this.setMediaError();
  }

  _updatePetConfirmVisibility() {
    if (!this.petConfirmRow) return;
    // Always visible when media is selected so the user can verify pet presence
    if (this.selectedMedia) {
      this.petConfirmRow.hidden = false;
    }
  }

  openModal() {
    this.cleanupMedia();
    scrubApiKeyFromLocalStorage();
    if (!this.modal) return;
    this.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const closeBtn = this.modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }

  closeModal(returnFocus = true) {
    if (this.state.scanning) return;
    this.cleanupMedia();
    if (this.modal) this.modal.hidden = true;
    document.body.style.overflow = '';
    if (returnFocus) {
      const scanBtn = document.querySelector('.scan-button');
      if (scanBtn) scanBtn.focus();
    }
  }

  showMediaStage(kind, name, meta) {
    this.setMediaError();
    if (this.uploadOptions) this.uploadOptions.hidden = true;
    if (this.mediaStage) this.mediaStage.hidden = false;
    if (this.mediaKind) this.mediaKind.textContent = kind;
    if (this.mediaName) this.mediaName.textContent = name;
    if (this.mediaMeta) this.mediaMeta.textContent = meta;

    // Reset confirmation state on new media
    this.isPetConfirmed = false;
    if (this.petConfirmCheck) this.petConfirmCheck.checked = false;
    if (this.btnConfirmIsPet) this.btnConfirmIsPet.classList.remove('active');
    if (this.btnConfirmNotPet) this.btnConfirmNotPet.classList.remove('active');

    // Populate pet name in verification prompt
    const pets = loadPets();
    const currentPet = pets[this.state.activePet];
    const petName = currentPet ? currentPet.name : 'your pet';
    this.petConfirmNameEls.forEach((el) => {
      el.textContent = petName;
    });

    if (this.petConfirmRow) this.petConfirmRow.hidden = false;

    // CRITICAL: Disable analyze button until explicitly confirmed
    if (this.analyzeButton) {
      this.analyzeButton.disabled = true;
      this.analyzeButton.innerHTML = '⚠️ Verify Pet Above to Analyze';
    }
  }

  rejectMedia(message) {
    this.cleanupMedia();
    this.setMediaError(message);
  }

  selectPhoto(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.rejectMedia('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      this.rejectMedia('That image is larger than 15 MB. Please choose a smaller file.');
      return;
    }
    this.cleanupMedia();
    this.selectedMedia = { method: 'Photo', file };
    this.previewUrl = URL.createObjectURL(file);
    this.previewImage.src = this.previewUrl;
    this.previewImage.hidden = false;
    this.showMediaStage('Photo selected', file.name, `${this.readableSize(file.size)} · Awaiting pet verification`);
  }

  selectVideo(file) {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      this.rejectMedia('Please choose a valid video file.');
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      this.rejectMedia('That video is larger than 200 MB. Please choose a shorter clip.');
      return;
    }
    this.cleanupMedia();
    this.selectedMedia = { method: 'Video', file };
    this.previewUrl = URL.createObjectURL(file);
    this.previewVideo.src = this.previewUrl;
    this.previewVideo.controls = true;
    this.previewVideo.hidden = false;
    this.showMediaStage('Video selected', file.name, `${this.readableSize(file.size)} · Checking duration…`);
    this.previewVideo.addEventListener('loadedmetadata', () => {
      if (!this.selectedMedia) return;
      if (Number.isFinite(this.previewVideo.duration) && this.previewVideo.duration > 120) {
        this.rejectMedia('Please choose a video that is 2 minutes or shorter.');
        return;
      }
      const seconds = Number.isFinite(this.previewVideo.duration) ? Math.round(this.previewVideo.duration) : 0;
      if (this.mediaMeta) this.mediaMeta.textContent = `${this.readableSize(file.size)} · ${seconds}s · Awaiting pet verification`;
    }, { once: true });
  }

  async startCamera() {
    this.cleanupMedia();
    this.setMediaError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.setMediaError('Camera access is not supported by your browser.');
      return;
    }
    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      this.previewVideo.srcObject = this.cameraStream;
      this.previewVideo.controls = false;
      this.previewVideo.hidden = false;
      this.previewVideo.play();
      this.showMediaStage('Live camera', 'Camera stream active', 'Position pet in frame and capture frame');
      if (this.captureButton) this.captureButton.hidden = false;
      if (this.analyzeButton) this.analyzeButton.disabled = true;
    } catch (err) {
      console.error('Camera access error', err);
      this.setMediaError('Could not access camera. Please allow camera permissions or upload a photo.');
    }
  }

  captureCameraFrame() {
    if (!this.cameraStream || !this.previewVideo.videoWidth) {
      this.setMediaError('The camera is still starting. Try capturing again in a moment.');
      return;
    }
    this.previewCanvas.width = this.previewVideo.videoWidth;
    this.previewCanvas.height = this.previewVideo.videoHeight;
    this.previewCanvas.getContext('2d').drawImage(this.previewVideo, 0, 0);
    this.previewCanvas.toBlob((blob) => {
      if (!blob) {
        this.setMediaError('The frame could not be captured. Please try again.');
        return;
      }
      this.stopCamera();
      this.selectedMedia = { method: 'Live camera', file: blob };
      this.previewUrl = URL.createObjectURL(blob);
      this.previewImage.src = this.previewUrl;
      this.previewImage.hidden = false;
      this.previewVideo.hidden = true;
      if (this.captureButton) this.captureButton.hidden = true;
      this.showMediaStage('Camera frame captured', 'live-camera-frame.jpg', `${this.readableSize(blob.size)} · Awaiting pet verification`);
    }, 'image/jpeg', 0.9);
  }

  async analyzeSelectedMedia() {
    if (!this.selectedMedia || this.state.scanning) return;
    const pets = loadPets();
    const currentPet = pets[this.state.activePet];
    if (!currentPet) return;

    // TREAT THE CONFIRMATION AS THE REAL PROTECTION:
    // Analysis is strictly blocked unless the user explicitly confirms the image shows their pet.
    if (!this.isPetConfirmed && (!this.petConfirmCheck || !this.petConfirmCheck.checked)) {
      this.setMediaError(`⚠️ Animal Verification Required: Please confirm this photo shows only ${currentPet.name} before running analysis.`);
      if (this.btnConfirmIsPet) this.btnConfirmIsPet.focus();
      return;
    }

    this.state.scanning = true;
    this.modal.classList.add('is-analyzing');
    if (this.mediaStage) this.mediaStage.classList.add('is-processing');
    if (this.modalTitle) this.modalTitle.textContent = `Analyzing ${currentPet.name}…`;
    if (this.modalCopy) this.modalCopy.textContent = `Verifying pet presence and extracting biomechanical posture alignment...`;
    if (this.analyzeButton) {
      this.analyzeButton.disabled = true;
      this.analyzeButton.innerHTML = 'Processing Pixels <span>•••</span>';
    }
    if (this.replaceButton) this.replaceButton.disabled = true;

    try {
      let result = null;
      const settings = loadSettings();
      const proxyUrl = (this.proxyUrlInput ? this.proxyUrlInput.value.trim() : '') || settings.proxyUrl || '';
      // Read key from memory only
      const apiKey = this.sessionApiKey || (this.geminiKeyInput ? this.geminiKeyInput.value.trim() : '');
      const allowHeuristic = Boolean(this.modal.querySelector('#allow-heuristic-fallback')?.checked);

      if (!apiKey && !proxyUrl && !allowHeuristic) {
        this.state.scanning = false;
        this.modal.classList.remove('is-analyzing');
        if (this.mediaStage) this.mediaStage.classList.remove('is-processing');
        if (this.analyzeButton) {
          this.analyzeButton.disabled = false;
          this.analyzeButton.innerHTML = 'Run Vision Analysis <span>→</span>';
        }
        if (this.replaceButton) this.replaceButton.disabled = false;
        this.setMediaError('🔑 Gemini Vision key or Proxy URL required for real AI analysis. Paste your session-only key above, or check the offline heuristic demo option.');
        if (this.geminiKeyInput) this.geminiKeyInput.focus();
        return;
      }

      if (this.selectedMedia.method === 'Video') {
        if (apiKey || proxyUrl) {
          try {
            extractCanvasFromMedia(this.previewVideo, this.previewCanvas);
            const model = (this.geminiModelSelect ? this.geminiModelSelect.value : '') || settings.geminiModel || 'gemini-3.7-flash';
            result = await runGeminiVisionAnalysis(this.previewCanvas, apiKey, currentPet, proxyUrl, model);
          } catch (llmErr) {
            if (!allowHeuristic) throw llmErr;
            console.warn('Gemini Vision API error on video frame, falling back to experimental offline heuristic:', llmErr);
            result = await analyzeVideoFrames(this.previewVideo, currentPet);
          }
        } else {
          result = await analyzeVideoFrames(this.previewVideo, currentPet);
        }
      } else {
        this.previewCanvas.hidden = false;
        this.previewImage.hidden = true;
        extractCanvasFromMedia(this.previewImage, this.previewCanvas);

        if (apiKey || proxyUrl) {
          try {
            const model = (this.geminiModelSelect ? this.geminiModelSelect.value : '') || settings.geminiModel || 'gemini-3.7-flash';
            result = await runGeminiVisionAnalysis(this.previewCanvas, apiKey, currentPet, proxyUrl, model);
          } catch (llmErr) {
            if (!allowHeuristic) {
              throw llmErr;
            }
            console.warn('Gemini Vision API error, falling back to experimental offline heuristic:', llmErr);
            result = analyzeImagePixels(this.previewCanvas, currentPet);
          }
        } else {
          result = analyzeImagePixels(this.previewCanvas, currentPet);
        }

        if (this.state.showVisionHud && result.isAnimalDetected) {
          renderBiomechanicsOverlay(this.previewCanvas, result);
        }
      }

      this.state.latestVisionResult = result;
      this.renderConfidenceBanner(result);

      // Check if animal was detected:
      if (!result.isAnimalDetected) {
        // NO ANIMAL DETECTED STATE
        this.state.scanning = false;
        this.modal.classList.remove('is-analyzing');
        if (this.mediaStage) this.mediaStage.classList.remove('is-processing');
        if (this.analyzeButton) {
          this.analyzeButton.disabled = false;
          this.analyzeButton.innerHTML = 'Choose Another Image <span>↺</span>';
        }
        if (this.replaceButton) this.replaceButton.disabled = false;

        if (this.noAnimalAlertCard) {
          this.noAnimalAlertCard.hidden = false;
          const subjectEl = this.noAnimalAlertCard.querySelector('[data-detected-subject]');
          if (subjectEl) subjectEl.textContent = result.detectedSubject;
          const reasonEl = this.noAnimalAlertCard.querySelector('[data-no-animal-desc]');
          if (reasonEl) reasonEl.textContent = result.rawExplanation;
        }

        if (this.cvResultsCard) this.cvResultsCard.hidden = true;
        this.showToast('No pet detected in uploaded image — baseline protected');
        return; // DO NOT update pet biometrics with bogus non-pet data!
      }

      // PET CONFIRMED DETECTED
      if (this.noAnimalAlertCard) this.noAnimalAlertCard.hidden = true;
      if (this.cvResultsCard) {
        this.cvResultsCard.hidden = false;
        const confEl = this.modal.querySelector('[data-res-confidence]');
        const breedEl = this.modal.querySelector('[data-res-breed]');
        if (breedEl) {
          if (result.breedEstimate) {
            breedEl.textContent = `${result.breedEstimate} (${result.breedConfidence}% visual confidence)`;
          } else if (this.selectedMedia.method === 'Video') {
            breedEl.textContent = 'Photo required for breed estimate';
          } else if (!apiKey) {
            breedEl.textContent = 'Add a Gemini key to estimate from pixels';
          } else {
            breedEl.textContent = 'Estimate unavailable';
          }
        }
        if (confEl) {
          confEl.textContent = `${result.confidenceScore}% (${result.confidenceLevel})`;
          confEl.style.color = result.confidenceLevel === 'LOW' ? 'var(--orange)' : 'var(--green)';
        }
        const hEl = this.modal.querySelector('[data-res-hunch]');
        if (hEl) hEl.textContent = `${result.metrics.kyphosisIndex}% (${result.metrics.spineAngleDeg}°)`;
        const sEl = this.modal.querySelector('[data-res-symmetry]');
        if (sEl) sEl.textContent = `${result.metrics.stanceSymmetryPct}%`;
        const gEl = this.modal.querySelector('[data-res-grimace]');
        if (gEl) gEl.textContent = `${result.metrics.grimaceIndicator}/10`;
        const sumEl = this.modal.querySelector('[data-res-summary]');
        if (sumEl) sumEl.textContent = result.rawExplanation;
      }

      // Apply real grounded metrics to pet
      currentPet.risk = result.risk;
      currentPet.pain = result.pain;
      currentPet.activity = result.activity;
      currentPet.posture = result.postureSummary;
      currentPet.observationAge = 'Checked just now';
      currentPet.lastAnalysisDate = new Date().toISOString();
      currentPet.lastScanConfidence = result.confidenceScore;
      currentPet.lastScanLevel = result.confidenceLevel || (result.confidenceScore >= 78 ? 'HIGH' : result.confidenceScore >= 55 ? 'MODERATE' : 'LOW');
      currentPet.lastScanMode = result.mode || 'local-cv';
      currentPet.trends['7D'][currentPet.trends['7D'].length - 1] = currentPet.activity;
      currentPet.trends['24H'][currentPet.trends['24H'].length - 1] = currentPet.activity;

      savePet(currentPet);

      // Save compressed 240px thumbnail to Photo Timeline for side-by-side comparison
      if (this.previewCanvas && this.previewCanvas.width > 0) {
        try {
          const thumbCanvas = document.createElement('canvas');
          const scale = Math.min(1, 240 / this.previewCanvas.width);
          thumbCanvas.width = Math.round(this.previewCanvas.width * scale);
          thumbCanvas.height = Math.round(this.previewCanvas.height * scale);
          thumbCanvas.getContext('2d').drawImage(this.previewCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
          addPhotoSnapshot({
            petId: currentPet.id,
            dataUrl: thumbCanvas.toDataURL('image/jpeg', 0.7),
            posture: result.postureSummary,
            risk: result.risk,
            pain: result.pain
          });
        } catch {
          // Ignore tainted canvas / quota errors
        }
      }

      this.state.lastUpdated = Date.now();
      this.onScanComplete();

      if (result.pain >= 35) {
        addSymptom({
          petId: currentPet.id,
          date: new Date().toISOString(),
          type: 'Posture / Biomechanical Shift',
          severity: result.pain >= 60 ? 'Severe' : 'Moderate',
          notes: `Vision AI detected: ${result.reasons.join(', ')}. ${result.rawExplanation}`,
          status: 'Monitoring'
        });
      }

      this.showToast(
        result.mode === 'vision-llm'
          ? 'Gemini Vision AI scan complete'
          : 'Rough 2D heuristic scan complete (add Gemini key for real AI Vision)'
      );

      window.setTimeout(() => {
        this.state.scanning = false;
        this.modal.classList.remove('is-analyzing');
        if (this.analyzeButton) {
          this.analyzeButton.disabled = false;
          this.analyzeButton.innerHTML = 'Run Vision Analysis <span>→</span>';
        }
        if (this.replaceButton) this.replaceButton.disabled = false;
        this.closeModal();
      }, 2600);

    } catch (err) {
      console.error('Vision analysis error', err);
      this.setMediaError('Vision analysis error: ' + (err.message || 'Could not process media pixels.'));
      this.state.scanning = false;
      this.modal.classList.remove('is-analyzing');
      if (this.analyzeButton) {
        this.analyzeButton.disabled = false;
        this.analyzeButton.innerHTML = 'Try Again <span>→</span>';
      }
      if (this.replaceButton) this.replaceButton.disabled = false;
    }
  }

  renderConfidenceBanner(result) {
    const confBanner = this.modal?.querySelector('[data-confidence-banner]');
    if (!confBanner || !result) return;

    confBanner.hidden = false;
    const isLLM = result.mode === 'vision-llm';
    const level = result.confidenceLevel || (result.confidenceScore >= 78 ? 'HIGH' : result.confidenceScore >= 55 ? 'MODERATE' : 'LOW');
    const tierClass = !result.isAnimalDetected || level === 'LOW'
      ? 'cv-confidence-banner--low'
      : isLLM && level === 'HIGH'
        ? 'cv-confidence-banner--high'
        : 'cv-confidence-banner--moderate';

    confBanner.className = `cv-confidence-banner ${tierClass}`;

    const titleEl = confBanner.querySelector('[data-confidence-title]');
    const scoreBigEl = confBanner.querySelector('[data-confidence-score-big]');
    const pillEl = confBanner.querySelector('[data-confidence-mode-pill]');
    const barEl = confBanner.querySelector('[data-confidence-bar]');
    const discEl = confBanner.querySelector('[data-confidence-disclaimer]');
    const focusKeyBtn = confBanner.querySelector('[data-focus-gemini-key]');

    if (scoreBigEl) {
      scoreBigEl.textContent = `${result.confidenceScore}%`;
    }
    if (titleEl) {
      titleEl.textContent = !result.isAnimalDetected
        ? `Scan Rejected — ${level} Confidence`
        : !isLLM || level === 'LOW'
          ? `Low-Confidence Heuristic Result (${level})`
          : `Verified Scan Confidence (${level})`;
    }
    if (focusKeyBtn) {
      focusKeyBtn.hidden = isLLM;
      if (!focusKeyBtn.dataset.bound) {
        focusKeyBtn.dataset.bound = '1';
        focusKeyBtn.addEventListener('click', () => {
          this.geminiKeyInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          this.geminiKeyInput?.focus();
        });
      }
    }
    if (pillEl) {
      pillEl.textContent = isLLM ? 'GEMINI AI' : 'ROUGH HEURISTIC';
      pillEl.className = `badge-pill ${isLLM && level === 'HIGH' && result.isAnimalDetected ? 'badge-mild' : 'badge-moderate'}`;
    }
    if (barEl) {
      barEl.style.width = `${Math.max(8, Math.min(100, Number(result.confidenceScore) || 15))}%`;
      barEl.style.background = !result.isAnimalDetected || level === 'LOW'
        ? 'var(--pink-deep)'
        : isLLM && level === 'HIGH'
          ? 'var(--green)'
          : 'var(--orange)';
    }
    if (discEl) {
      if (!result.isAnimalDetected) {
        discEl.textContent = isLLM
          ? `Gemini AI did not detect a pet (${result.detectedSubject || 'non-pet subject'}). Baseline protected.`
          : `Rough 2D heuristic flagged non-pet subject (${result.detectedSubject || 'uncertain'}). Upload a clear pet photo or add a Gemini key for real AI classification.`;
      } else {
        discEl.textContent = isLLM
          ? 'Gemini Vision AI (observational guidance only — not a veterinary diagnosis).'
          : 'WARNING: Rough 2D contour heuristic (~50% accuracy on unseen photos). Add a Gemini key in Cloud & AI Settings for real AI posture & breed analysis.';
      }
    }
  }
}
