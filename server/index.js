// Import the Express framework to create the server and handle routing
import express from "express";
// Import CORS middleware to allow the React frontend (port 3000) to communicate
// with this backend (port 3001) - without this, the browser would block requests
import cors from "cors";
// Initialise the Express application
const app = express();
// Define the port the backend server will listen on
const PORT = 3001;
// Enable CORS for all incoming requests so the frontend can connect
app.use(cors());
// Enable automatic JSON parsing for incoming request bodies
app.use(express.json());
// Basic health-check route - useful for confirming the server is running during development
app.get("/", (req, res) => {
  res.send("Server is running");
});
// Builds a tier-specific prompt to send to the Mistral 7B model via Ollama.
// The prompt changes based on the requested explanation level (beginner/intermediate/advanced).
// Each prompt uses a few-shot example to guide the model's tone, structure, and vocabulary -
// this is based on Brown et al. (2020)'s few-shot learning approach to improve LLM consistency.
function buildPrompt(level, text) {
  if (level === "beginner") {
    // Beginner prompt: instructs the model to use a simple analogy and plain language.
    // The waiter/restaurant example acts as a few-shot exemplar to demonstrate
    // the expected style - accessible, relatable, and jargon-free.
    // Target length is 5–7 sentences to avoid cognitive overload for novice learners.
    return `You are explaining technical concepts to beginners using simple language.

Example:
Text: "APIs allow different software applications to communicate with each other."
Beginner explanation: Think of an API like a waiter at a restaurant. You don't go into the kitchen to cook your own food. Instead, you tell the waiter your order, the waiter takes it to the kitchen, and brings back your meal. An API works the same way - it takes your request from one program, delivers it to another program, and brings back the response. This lets different apps work together without you needing to know how they're built inside.

Now explain this text for beginners. Start with a simple analogy and avoid technical jargon. Write a complete explanation in 5-7 sentences:
${text}

Beginner explanation:`;
  }

  if (level === "intermediate") {
    // Intermediate prompt: assumes some prior knowledge and introduces technical terminology.
    // The few-shot example demonstrates how to define terms in context (e.g. API stands for...)
    // and connect concepts to real-world applications like weather apps.
    // Target length is 6-8 sentences to allow more depth while staying focused.
    return `You are explaining technical concepts to someone with intermediate knowledge. Use technical terms but explain them clearly.

Example:
Text: "APIs allow different software applications to communicate with each other."
Intermediate explanation: An API (Application Programming Interface) is a set of rules and protocols that allows different software applications to communicate. When you use an app on your phone that shows weather data, that app uses an API to request information from a weather service's server. The API defines what requests you can make, how to make them, and what format the data will be returned in. This standardized communication method means developers can integrate third-party services without needing to understand the internal workings of those services.

Now explain this text for intermediate learners. Use appropriate technical terms from the text where relevant. Write a complete explanation in 6-8 sentences:
${text}

Intermediate explanation:`;
  }
  // Advanced prompt: assumes expert-level prior knowledge.
  // No analogies - focuses on technical precision, brevity, and depth.
  // The few-shot example demonstrates use of correct terminology (REST, GraphQL,
  // microservices, loose coupling) to guide the model toward expert-level content.
  // Shorter target length (4–6 sentences) reflects how experts prefer dense, efficient information.
  return `You are explaining technical concepts to advanced learners. Be concise and technical.

Example:
Text: "APIs allow different software applications to communicate with each other."
Advanced explanation: APIs define contracts between software components using standardized protocols (REST, GraphQL, gRPC). They expose endpoints that accept requests with specific parameters and return structured responses, typically in JSON or XML. This abstraction layer enables loose coupling between services, supporting microservices architectures and third-party integrations while encapsulating implementation details behind a versioned interface.

Now explain this text for advanced learners. Be technical and concise. Write a complete explanation in 4-6 sentences:
${text}

Advanced explanation:`;
}
// POST endpoint that receives the user's text and chosen tier from the React frontend,
// sends a constructed prompt to the locally-hosted Mistral 7B model via Ollama,
// and returns a cleaned, tier-appropriate explanation.
app.post("/api/explain", async (req, res) => {
  // Destructure the text and level values from the request body
  const { text, level } = req.body;
  // Default to "beginner" if no level is provided; normalise to lowercase for consistency
  const chosenLevel = (level || "beginner").toLowerCase();
  // Log the incoming request level for debugging purposes during development
  console.log("REQ level:", level, "| chosenLevel:", chosenLevel);
  // Validate that the user actually submitted some text - return a 400 error if not
  if (!text || !text.trim()) {
    return res.status(400).json({ error: "No text provided" });
  }

  try {
    // Send the constructed prompt to Ollama's local HTTP API.
    // stream: false means we wait for the full response before processing,
    // rather than handling it token-by-token.
    const ollamaRes = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "mistral:7b-instruct",
        stream: false,
        prompt: buildPrompt(chosenLevel, text),
        options: {
          // num_predict limits output length to 450 tokens, keeping responses focused
          // and preventing the model from over-generating beyond the desired tier length
          num_predict: 450,
          // temperature: 0.3 keeps outputs relatively deterministic and consistent -
          // important for an educational tool where reliability matters more than creativity
          temperature: 0.3,
          // top_p: 0.9 allows some vocabulary variation while keeping responses coherent
          top_p: 0.9,
          // repeat_penalty: 1.1 lightly discourages the model from repeating phrases,
          // improving the readability and naturalness of explanations
          repeat_penalty: 1.1,  
          // Stop sequences prevent the model from generating content beyond the
          // intended tier - this was a key fix for the "tier bleed" issue discovered
          // during iteration 3, where the model would continue into the next tier's content
          stop: [
            "\n\nBeginner",
            "\n\nIntermediate", 
            "\n\nAdvanced",
            "\nFor beginner",
            "\nFor intermediate",
            "\nFor advanced",
            "**Beginner",
            "**Intermediate",
            "**Advanced",
            "\nExample:",
            "\n\n---",
            "\n\nNow explain"
          ]
        },
      }),
    });
    // Parse the JSON response from Ollama and extract the generated text
    const ollamaData = await ollamaRes.json();
    let cleaned = (ollamaData.response || "").trim();

    // Step 1 - Label removal:
    // Despite explicit instructions, the model sometimes prefixes responses with
    // labels like "Beginner:" or "Advanced explanation:". These are stripped using
    // regex to keep the output clean and interface-ready.
    cleaned = cleaned
      .replace(/^\s*(for\s+)?(beginners?|intermediates?|advanced)\s*:?\s*/i, "")
      .replace(/^\s*(beginner|intermediate|advanced)\s+explanation\s*:?\s*/i, "")
      .trim();

    // Step 2 - Section boundary detection:
    // Even with stop sequences, the model occasionally generates content for multiple tiers.
    // This scans the response for section markers and truncates at the earliest one found,
    // ensuring only the relevant tier's explanation is returned to the user.
    const sectionMarkers = [
      "\n\nbeginner",
      "\n\nintermediate", 
      "\n\nadvanced",
      "\nfor beginner",
      "\nfor intermediate",
      "\nfor advanced",
      "\nexample:",
      "\n\nanother",
      "\nnow explain"
    ];

    const lower = cleaned.toLowerCase();
    let earliestCut = -1;

    for (const marker of sectionMarkers) {
      const idx = lower.indexOf(marker);
      // Track the earliest-occurring marker so it cuts at the right point
      if (idx !== -1 && (earliestCut === -1 || idx < earliestCut)) {
        earliestCut = idx;
      }
    }
    // If a marker was found, truncate the response at that point
    if (earliestCut !== -1) {
      cleaned = cleaned.slice(0, earliestCut).trim();
    }

    // Step 3 - Sentence completion:
    // The token cap (num_predict) can cut responses mid-sentence.
    // This ensures the output always ends on a complete sentence, keeping
    // responses polished and professional for the student-facing UI.
    if (cleaned && !/[.!?]\s*$/.test(cleaned)) {
      // Find the last occurence of sentence-ending punctuation
      const lastPeriod = cleaned.lastIndexOf(".");
      const lastQuestion = cleaned.lastIndexOf("?");
      const lastExclaim = cleaned.lastIndexOf("!");
      const lastPunct = Math.max(lastPeriod, lastQuestion, lastExclaim);
      
      if (lastPunct > 100 && lastPunct > cleaned.length * 0.6) {
      // Punctuation found well into the response - safe to truncate here  
        cleaned = cleaned.slice(0, lastPunct + 1).trim();
      } else if (lastPunct > 0) {
        // Punctuation found earlier - still truncate to avoid a dangling sentence
        cleaned = cleaned.slice(0, lastPunct + 1).trim();
      } else {
        // No punctuation found at all - append a period as a fallback
        cleaned = cleaned.trim() + ".";
      }
    }
    // Log the final cleaned response length and content for debugging
    console.log(`✅ ${chosenLevel} response (${cleaned.length} chars):`, cleaned);
    // Return the cleaned explanation and the tier level to the frontend
    return res.json({
      level: chosenLevel,
      explanation: cleaned
    });

  } catch (err) {
    // Catch any errors from the Ollama API call and return a 500 response
    console.error("Backend error:", err);
    return res.status(500).json({ error: "Failed to call Ollama." });
  }
});
// Start the server and listen on the defined port
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});