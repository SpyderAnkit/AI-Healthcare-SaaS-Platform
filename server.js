/**
 * ==========================================================================
 * ONLINE HEALTHCARE: SECURE NODE/EXPRESS AI BACKEND SERVER (ES MODULES)
 * ==========================================================================
 */

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenerativeAI } from "@google/generative-ai";

// Load Environment Configuration
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for all routes (to support local static file:// and web hosts)
app.use(cors());

// Parse JSON payload bodies
app.use(express.json());

// Initialize Google Gemini SDK Client
const geminiApiKey = process.env.GEMINI_API_KEY;
let aiModel = null;

if (geminiApiKey) {
  try {
    const ai = new GoogleGenerativeAI(geminiApiKey);
    // Use gemini-1.5-flash model
    aiModel = ai.getGenerativeModel({ model: "gemini-1.5-flash" });
    console.log("🚀 Google Gemini Pro client initialized successfully.");
  } catch (err) {
    console.error("⚠️ Failed to initialize Google Gemini client: ", err.message);
  }
} else {
  console.warn("⚠️ GEMINI_API_KEY is not defined in .env. Falling back to local clinical parser.");
}

// Emergency symptom triggers list
const EMERGENCY_TRIGGERS = [
  "chest pain", "tightness in chest", "angina",
  "short of breath", "shortness of breath", "breathing difficulty", "cannot breathe", "gasping",
  "unconscious", "unconsciousness", "passed out", "fainting",
  "severe bleeding", "hemorrhage", "heavy bleeding"
];

/* ==========================================================================
   ROUTE: POST /analyze
   ========================================================================== */
app.post("/analyze", async (req, res) => {
  const { symptoms } = req.body;

  // 1. Request validation
  if (!symptoms || typeof symptoms !== "string" || symptoms.trim().length === 0) {
    return res.status(400).json({
      error: "Invalid input. Please provide a descriptive symptom string inside the symptoms parameter."
    });
  }

  const query = symptoms.trim();
  console.log(`🔍 Received analysis request for: "${query.substring(0, 60)}..."`);

  // 2. Perform Emergency Symptom checking first
  let isEmergency = false;
  const lowerQuery = query.toLowerCase();
  for (const trigger of EMERGENCY_TRIGGERS) {
    if (lowerQuery.includes(trigger)) {
      isEmergency = true;
      break;
    }
  }

  // 3. Coordinate AI connection or fallback
  try {
    let resultData = null;

    if (aiModel) {
      // Connect to Gemini Pro API
      resultData = await fetchDiagnosisFromGemini(query);
    } else {
      // Offline fallback clinical parser
      console.log("ℹ️ Server running in local fallback mode. Parsing symptoms internally...");
      resultData = runLocalClinicalHeuristics(query);
    }

    // 4. Force Emergency parameters if triggered locally
    if (isEmergency) {
      resultData.severity = "High";
      if (!resultData.precautions.some(p => p.toLowerCase().includes("emergency"))) {
        resultData.precautions.unshift("Seek immediate emergency clinical care!");
      }
    }

    // Add disclaimer signature to return payload
    resultData.disclaimer = "This AI-generated response is not professional medical advice.";

    console.log("✅ Analysis resolved successfully. Responding with JSON data.");
    return res.json(resultData);

  } catch (err) {
    console.error("⚠️ AI Generation error: ", err.message);
    
    // In case of any API or parse failure, gracefully fallback to local medical parser
    console.log("ℹ️ Triggering backend clinical fallback parser to guarantee endpoint stability...");
    const fallbackData = runLocalClinicalHeuristics(query);
    if (isEmergency) {
      fallbackData.severity = "High";
    }
    fallbackData.disclaimer = "This AI-generated response is not professional medical advice.";
    
    return res.json(fallbackData);
  }
});

/* ==========================================================================
   HELPER: Gemini API Content Fetcher
   ========================================================================== */
async function fetchDiagnosisFromGemini(symptoms) {
  // Construct a strict Prompt to force valid structured JSON data output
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

  const result = await aiModel.generateContent(prompt);
  const response = await result.response;
  const responseText = response.text().trim();
  
  // Clean markdown block tags if Google accidentally appends them
  const cleanedJSONText = responseText
    .replace(/^```json/i, "")
    .replace(/^```/, "")
    .replace(/```$/, "")
    .trim();

  // Parse text payload back to Javascript Object
  return JSON.parse(cleanedJSONText);
}

/* ==========================================================================
   HELPER: Local Clinical Parser (Emergency and standard Fallbacks)
   ========================================================================== */
function runLocalClinicalHeuristics(text) {
  const query = text.toLowerCase();
  
  // Default Low Assessment
  let assessment = {
    suspectedConditions: ["General Exhaustion", "Dehydration"],
    severity: "Low",
    specialist: "General Physician",
    precautions: [
      "Hydrate with plenty of water & electrolytes",
      "Rest in a quiet, dark room",
      "Monitor body temperature hourly"
    ]
  };

  // Internal Heuristics
  if (query.includes("chest pain") || query.includes("tightness in chest") || query.includes("heart attack")) {
    assessment = {
      suspectedConditions: ["Acute Angina", "Costochondritis", "Myocardial Ischemia"],
      severity: "High",
      specialist: "Cardiologist",
      precautions: [
        "Sit upright and rest immediately",
        "Do not engage in physical stress or heavy breathing",
        "Call emergency services immediately if pain spreads to arm, jaw, or neck"
      ]
    };
  } else if (query.includes("breathing difficulty") || query.includes("shortness of breath") || query.includes("short of breath") || query.includes("asthma")) {
    assessment = {
      suspectedConditions: ["Bronchial Asthma Flare-up", "Acute Bronchitis", "Pneumonitis"],
      severity: "High",
      specialist: "Pulmonologist",
      precautions: [
        "Use your rescue inhaler if prescribed",
        "Sit in a well-ventilated, smoke-free space",
        "Avoid triggers like cold air, dust, and pollen"
      ]
    };
  } else if (query.includes("fever") || query.includes("chills") || query.includes("cold") || query.includes("cough")) {
    assessment = {
      suspectedConditions: ["Viral Influenza", "Acute Rhinopharyngitis", "Lobar Pneumonia"],
      severity: "Medium",
      specialist: "General Physician",
      precautions: [
        "Use paracetamol for high temperatures",
        "Drink warm broths, herbal tea, and water",
        "Self-isolate to prevent the spread of transmission"
      ]
    };
  } else if (query.includes("headache") || query.includes("migraine") || query.includes("dizziness") || query.includes("migrane")) {
    assessment = {
      suspectedConditions: ["Migraine Attack", "Tension Type Headache", "Vertigo Syndromes"],
      severity: "Medium",
      specialist: "Neurologist",
      precautions: [
        "Lie down in a darkened, silent room",
        "Avoid digital displays and computer screens",
        "Apply a cold compress on your forehead or temples"
      ]
    };
  } else if (query.includes("bleeding") || query.includes("hemorrhage")) {
    assessment = {
      suspectedConditions: ["Laceration Trauma", "Platelet Dysfunction Coagulation"],
      severity: "High",
      specialist: "Trauma Surgeon",
      precautions: [
        "Apply direct, continuous pressure to the wound with sterile gauze",
        "Elevate the bleeding limb above heart level",
        "Do not remove blood-soaked dressings; add more on top"
      ]
    };
  } else if (query.includes("fatigue") || query.includes("tired") || query.includes("exhausted")) {
    assessment = {
      suspectedConditions: ["Chronic Fatigue Syndrome", "Iron Deficiency Anemia", "Vitamin D Deficiency"],
      severity: "Low",
      specialist: "General Physician",
      precautions: [
        "Perform a full blood panel assessment",
        "Establish a solid, deep sleeping schedule",
        "Supplement with daily iron and multivitamins"
      ]
    };
  }

  return assessment;
}

// Start Server Listen
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
