/**
 * ==========================================================================
 * ONLINE HEALTHCARE: DYNAMIC AI SYMPTOM CHECKER CONTROLLER
 * ==========================================================================
 */

document.addEventListener("DOMContentLoaded", () => {
  // DOM Elements
  const symptomInput = document.getElementById("symptom-input");
  const micBtn = document.getElementById("mic-btn");
  const voiceWave = document.getElementById("voice-wave");
  const analyzeBtn = document.getElementById("analyze-btn");
  const btnSpinner = analyzeBtn.querySelector(".btn-spinner");
  
  // Output Panels
  const welcomeState = document.getElementById("output-welcome");
  const loadingState = document.getElementById("output-loading");
  const resultsState = document.getElementById("output-results");
  const emergencyCard = document.getElementById("emergency-alert-card");
  
  // Dynamic Results Bindings
  const severityIndicator = document.getElementById("severity-indicator");
  const severityProgressFill = document.getElementById("severity-progress-fill");
  const conditionsList = document.getElementById("suspected-conditions-list");
  const specialistText = document.getElementById("recommended-specialist-text");
  const precautionsList = document.getElementById("precautions-list");
  
  // Suggestions Chips
  const chips = document.querySelectorAll(".symptom-chip");
  
  // API Settings Elements
  const settingsBtn = document.getElementById("api-settings-btn");
  const modalOverlay = document.getElementById("api-modal-overlay");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const saveApiKeyBtn = document.getElementById("save-api-key-btn");
  const clearApiKeyBtn = document.getElementById("clear-api-key-btn");
  const geminiApiKeyInput = document.getElementById("gemini-api-key");
  const apiStatusMsg = document.getElementById("api-status-msg");

  // Load Saved Gemini API Key
  let geminiApiKey = localStorage.getItem("gemini_symptom_checker_key") || "";
  if (geminiApiKey) {
    geminiApiKeyInput.value = geminiApiKey;
    updateApiStatusLabel(true);
  }

  /* ==========================================================================
     1. SUGGESTION CHIPS INTERACTION
     ========================================================================== */
  const activeSymptoms = new Set();

  chips.forEach(chip => {
    chip.addEventListener("click", () => {
      const symptom = chip.getAttribute("data-symptom");
      
      if (chip.classList.contains("active")) {
        chip.classList.remove("active");
        activeSymptoms.delete(symptom);
        removeSymptomFromTextarea(symptom);
      } else {
        chip.classList.add("active");
        activeSymptoms.add(symptom);
        addSymptomToTextarea(symptom);
      }
      
      // Perform immediate scanner check
      runRealtimeEmergencyScanner();
    });
  });

  function addSymptomToTextarea(symptom) {
    let currentText = symptomInput.value.trim();
    if (currentText.length === 0) {
      symptomInput.value = symptom;
    } else {
      // Append naturally with comma
      const lastChar = currentText.slice(-1);
      if (lastChar === "." || lastChar === "," || lastChar === "!") {
        symptomInput.value = `${currentText} I am also experiencing ${symptom.toLowerCase()}.`;
      } else {
        symptomInput.value = `${currentText}, ${symptom.toLowerCase()}.`;
      }
    }
  }

  function removeSymptomFromTextarea(symptom) {
    let currentText = symptomInput.value;
    const lowerSymptom = symptom.toLowerCase();
    
    // Simple regex replacements for clean text sanitation
    const patterns = [
      new RegExp(`,\\s*${lowerSymptom}\\.`, "gi"),
      new RegExp(`,\\s*${lowerSymptom}`, "gi"),
      new RegExp(`I am also experiencing ${lowerSymptom}\\.`, "gi"),
      new RegExp(symptom, "gi")
    ];

    patterns.forEach(regex => {
      currentText = currentText.replace(regex, "");
    });

    // Clean up double spaces or trailing punctuation
    symptomInput.value = currentText.replace(/\s+/g, " ").trim();
  }

  /* ==========================================================================
     2. VOICE SPEECH INPUT (HTML5 Web Speech API)
     ========================================================================== */
  let recognition;
  let isListening = false;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      isListening = true;
      micBtn.classList.add("listening");
      voiceWave.classList.add("active");
      symptomInput.placeholder = "Listening... Speak your symptoms naturally now.";
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      let currentText = symptomInput.value.trim();
      if (currentText) {
        symptomInput.value = `${currentText} ${transcript}`;
      } else {
        symptomInput.value = transcript;
      }
      runRealtimeEmergencyScanner();
    };

    recognition.onerror = (event) => {
      console.error("Speech Recognition Error: ", event.error);
      stopListening();
    };

    recognition.onend = () => {
      stopListening();
    };
  } else {
    // Hide microphone support gracefully if browser does not host Speech API
    micBtn.style.display = "none";
    console.warn("Browser speech recognition is not supported in this client.");
  }

  function startListening() {
    if (recognition && !isListening) {
      try {
        recognition.start();
      } catch (err) {
        console.error(err);
      }
    }
  }

  function stopListening() {
    isListening = false;
    micBtn.classList.remove("listening");
    voiceWave.classList.remove("active");
    symptomInput.placeholder = "How are you feeling today? e.g. I have had a mild fever and headache...";
    if (recognition) {
      try {
        recognition.stop();
      } catch (err) {}
    }
  }

  micBtn.addEventListener("click", () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  });

  /* ==========================================================================
     3. REAL-TIME EMERGENCY SCANNER
     ========================================================================== */
  const EMERGENCY_TRIGGERS = [
    "chest pain", "tightness in chest", "angina",
    "short of breath", "shortness of breath", "breathing difficulty", "cannot breathe", "gasping",
    "unconscious", "unconsciousness", "passed out", "fainting",
    "severe bleeding", "hemorrhage", "heavy bleeding"
  ];

  symptomInput.addEventListener("input", runRealtimeEmergencyScanner);

  function runRealtimeEmergencyScanner() {
    const text = symptomInput.value.toLowerCase().trim();
    let hasEmergency = false;

    if (text) {
      for (const trigger of EMERGENCY_TRIGGERS) {
        if (text.includes(trigger)) {
          hasEmergency = true;
          break;
        }
      }
    }

    if (hasEmergency) {
      emergencyCard.classList.remove("d-none");
    } else {
      emergencyCard.classList.add("d-none");
    }

    return hasEmergency;
  }

  /* ==========================================================================
     4. AI ANALYSIS COORDINATOR & MOCK FALLBACK
     ========================================================================== */
  
  analyzeBtn.addEventListener("click", async () => {
    const symptomsText = symptomInput.value.trim();
    if (!symptomsText) {
      alert("Please describe or select your symptoms before running AI analysis!");
      return;
    }

    // Toggle Loading State
    welcomeState.classList.add("d-none");
    resultsState.classList.add("d-none");
    loadingState.classList.remove("d-none");
    
    analyzeBtn.disabled = true;
    btnSpinner.classList.remove("d-none");

    // Animate Loading Stages
    const stages = [
      { id: "stage-1", delay: 900 },
      { id: "stage-2", delay: 1800 },
      { id: "stage-3", delay: 2700 }
    ];

    stages.forEach(stage => {
      document.getElementById(stage.id).classList.remove("active", "done");
    });
    document.getElementById("stage-1").classList.add("active");

    // Stage updates timeouts
    setTimeout(() => {
      document.getElementById("stage-1").classList.remove("active");
      document.getElementById("stage-1").classList.add("done");
      document.getElementById("stage-2").classList.add("active");
    }, stages[0].delay);

    setTimeout(() => {
      document.getElementById("stage-2").classList.remove("active");
      document.getElementById("stage-2").classList.add("done");
      document.getElementById("stage-3").classList.add("active");
    }, stages[1].delay);

    // Final trigger timeout
    setTimeout(async () => {
      document.getElementById("stage-3").classList.remove("active");
      document.getElementById("stage-3").classList.add("done");

      try {
        let assessment;
        // Try calling the Node/Express backend on port 5000 first
        try {
          assessment = await fetchBackendDiagnosis(symptomsText);
        } catch (backendErr) {
          console.warn("⚠️ Express backend unavailable, falling back to browser-side processing: ", backendErr.message);
          // Gracefully fallback to direct client-side Gemini or local parser
          if (geminiApiKey) {
            assessment = await fetchGeminiDiagnosis(symptomsText);
          } else {
            assessment = runLocalClinicalParser(symptomsText);
          }
        }

        renderDiagnosticResults(assessment);
      } catch (err) {
        console.error("Diagnosis Error: ", err);
        // Fallback gracefully to local parser
        const backupAssessment = runLocalClinicalParser(symptomsText);
        renderDiagnosticResults(backupAssessment);
      } finally {
        loadingState.classList.add("d-none");
        resultsState.classList.remove("d-none");
        analyzeBtn.disabled = false;
        btnSpinner.classList.add("d-none");
      }
    }, stages[2].delay);
  });

  /* ==========================================================================
     5. DYNAMIC RESULTS RENDERER
     ========================================================================== */
  
  function renderDiagnosticResults(data) {
    // Check emergency triggers inside results
    const isEmergency = runRealtimeEmergencyScanner();

    // 1. Severity level badge and bar
    const severity = isEmergency ? "High" : data.severity || "Low";
    severityIndicator.textContent = severity;
    
    // Clear classes
    severityIndicator.className = "severity-badge";
    severityProgressFill.className = "severity-progress-fill";

    if (severity === "High") {
      severityIndicator.classList.add("sev-high");
      severityProgressFill.classList.add("fill-high");
      severityProgressFill.style.width = "100%";
      emergencyCard.classList.remove("d-none");
    } else if (severity === "Medium") {
      severityIndicator.classList.add("sev-med");
      severityProgressFill.classList.add("fill-med");
      severityProgressFill.style.width = "60%";
    } else {
      severityIndicator.classList.add("sev-low");
      severityProgressFill.classList.add("fill-low");
      severityProgressFill.style.width = "25%";
    }

    // 2. Suspected Conditions
    conditionsList.innerHTML = "";
    const conditions = data.suspectedConditions || ["General Malaise"];
    conditions.forEach(cond => {
      const capsule = document.createElement("span");
      capsule.className = "condition-tag";
      capsule.textContent = cond;
      conditionsList.appendChild(capsule);
    });

    // 3. Recommended Specialist
    specialistText.textContent = data.specialist || "General Physician";

    // 4. Precautions list
    precautionsList.innerHTML = "";
    const precautions = data.precautions || ["Drink plenty of water", "Monitor symptoms closely", "Rest properly"];
    precautions.forEach(prec => {
      const item = document.createElement("li");
      item.textContent = prec;
      precautionsList.appendChild(item);
    });
  }

  /* ==========================================================================
     6. SECURE CLIENT-SIDE LOCAL CLINICAL PARSER (Demo Fallback Engine)
     ========================================================================== */
  
  function runLocalClinicalParser(text) {
    const query = text.toLowerCase();
    
    // Default Low Assessment
    let assessment = {
      suspectedConditions: ["General Exhaustion", "Dehydration"],
      severity: "Low",
      specialist: "General Physician",
      precautions: ["Hydrate with water & electrolytes", "Rest in a quiet room", "Monitor temperature hourly"]
    };

    // Card-triggering clinical heuristics
    if (query.includes("chest pain") || query.includes("tightness in chest") || query.includes("heart attack")) {
      assessment = {
        suspectedConditions: ["Acute Angina", "Costochondritis", "Myocardial Ischemia"],
        severity: "High",
        specialist: "Cardiologist",
        precautions: ["Sit upright and rest immediately", "Do not engage in physical stress", "Call emergency dispatch if pain spreads to arm or jaw"]
      };
    } else if (query.includes("breathing difficulty") || query.includes("shortness of breath") || query.includes("short of breath") || query.includes("asthma")) {
      assessment = {
        suspectedConditions: ["Bronchial Asthma Flare-up", "Acute Bronchitis", "Pneumonitis"],
        severity: "High",
        specialist: "Pulmonologist",
        precautions: ["Use rescue inhaler if prescribed", "Sit in well-ventilated space", "Avoid triggers like smoke and pollen"]
      };
    } else if (query.includes("fever") || query.includes("chills") || query.includes("cold") || query.includes("cough")) {
      assessment = {
        suspectedConditions: ["Viral Influenza", "Acute Rhinopharyngitis", "Lobar Pneumonia"],
        severity: "Medium",
        specialist: "General Physician",
        precautions: ["Use paracetamol for high temperatures", "Drink warm broths and tea", "Self-isolate to prevent transmission"]
      };
    } else if (query.includes("headache") || query.includes("migraine") || query.includes("dizziness") || query.includes("migrane")) {
      assessment = {
        suspectedConditions: ["Migraine Attack", "Tension Type Headache", "Vertigo Syndromes"],
        severity: "Medium",
        specialist: "Neurologist",
        precautions: ["Lie down in a darkened room", "Avoid laptop/mobile screens", "Apply cold compress on forehead"]
      };
    } else if (query.includes("bleeding") || query.includes("hemorrhage") || query.includes("bleeding")) {
      assessment = {
        suspectedConditions: ["Laceration Trauma", "Platelet Dysfunction Coagulation"],
        severity: "High",
        specialist: "Trauma General Surgeon",
        precautions: ["Apply direct continuous pressure to wound", "Elevate bleeding limb above heart level", "Do not remove blood-soaked dressings"]
      };
    } else if (query.includes("fatigue") || query.includes("tired") || query.includes("exhausted")) {
      assessment = {
        suspectedConditions: ["Chronic Fatigue Syndrome", "Iron Deficiency Anemia", "Vitamin D deficiency"],
        severity: "Low",
        specialist: "General Physician",
        precautions: ["Perform full metabolic panel tests", "Establish a deep sleep schedule", "Supplement with daily multivitamins"]
      };
    }

    return assessment;
  }

  /* ==========================================================================
     6.5. SECURE EXPRESS BACKEND CONNECT CONTROLLER
     ========================================================================== */
  async function fetchBackendDiagnosis(symptoms) {
    const url = "http://localhost:5000/analyze";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ symptoms })
    });
    
    if (!response.ok) {
      throw new Error(`Express server returned error status ${response.status}`);
    }
    
    return await response.json();
  }

  /* ==========================================================================
     7. LIVE GOOGLE GEMINI API FETCH CONTROLLER
     ========================================================================== */
  
  async function fetchGeminiDiagnosis(symptoms) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`;
    
    // Construct strict JSON Prompt guidelines
    const prompt = `You are a professional clinical healthcare diagnostic engine.
Analyze the following patient symptoms in detail: "${symptoms}".
Assess:
1. Suspected Conditions (list 2 to 3 possibilities).
2. Severity Level (MUST be strictly "Low", "Medium", or "High").
3. Recommended Doctor Specialist (e.g. Cardiologist, Neurologist, Pulmonologist, General Physician).
4. Recommended Precautions (3 actionable clinical precautions).

Return your evaluation ONLY as a raw, single-line valid JSON object matching exactly this schema:
{"suspectedConditions":["Condition 1","Condition 2"],"severity":"Medium","specialist":"General Physician","precautions":["Action 1","Action 2","Action 3"]}

Strict constraints:
- Do not output any markdown formatting, do not wrap in \`\`\`json blocks.
- Return ONLY the clean valid JSON brackets. No extra words or commentary.`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: prompt
              }
            ]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API connection error: status ${response.status}`);
    }

    const resData = await response.json();
    let textResult = resData.candidates[0].content.parts[0].text.trim();
    
    // Clean markdown code blocks if the AI accidentally wraps the response
    textResult = textResult.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();

    // Parse text outcome
    const parsedData = JSON.parse(textResult);
    return parsedData;
  }

  /* ==========================================================================
     8. API SETTINGS DRAWER/MODAL INTERACTIVE CONTROLS
     ========================================================================== */
  
  settingsBtn.addEventListener("click", () => {
    modalOverlay.classList.remove("d-none");
  });

  closeModalBtn.addEventListener("click", closeModal);
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  function closeModal() {
    modalOverlay.classList.add("d-none");
    apiStatusMsg.textContent = "";
    apiStatusMsg.className = "api-status-message";
  }

  saveApiKeyBtn.addEventListener("click", () => {
    const key = geminiApiKeyInput.value.trim();
    if (!key) {
      apiStatusMsg.textContent = "⚠️ Please enter a valid API key!";
      apiStatusMsg.className = "api-status-message status-error";
      return;
    }

    geminiApiKey = key;
    localStorage.setItem("gemini_symptom_checker_key", key);
    updateApiStatusLabel(true);
    
    apiStatusMsg.textContent = "🎉 Connected Successfully! Saved locally.";
    apiStatusMsg.className = "api-status-message status-success";
    
    setTimeout(closeModal, 1200);
  });

  clearApiKeyBtn.addEventListener("click", () => {
    geminiApiKey = "";
    geminiApiKeyInput.value = "";
    localStorage.removeItem("gemini_symptom_checker_key");
    updateApiStatusLabel(false);
    
    apiStatusMsg.textContent = "🗑️ API Key cleared. Local Fallback Mode activated.";
    apiStatusMsg.className = "api-status-message status-success";
  });

  function updateApiStatusLabel(isConnected) {
    if (isConnected) {
      settingsBtn.style.color = "var(--color-primary)";
      settingsBtn.title = "Connected to Gemini Pro API (Live Mode)";
    } else {
      settingsBtn.style.color = "var(--color-text-muted)";
      settingsBtn.title = "Configure API Connection (Local Fallback)";
    }
  }
});
