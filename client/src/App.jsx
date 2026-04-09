// useState is the only React hook needed here - all UI state is local to this component,
// which keeps the architecture simple and aligned with the minimalist design philosophy.
import { useState } from "react";
// The 1500-character input limit is a core design decision documented in my dissertation.
// It was introduced in iteration 2 after unrestricted input caused model drift and
// superficial explanations. Defining it as a constant makes it easy to adjust in future iterations.
const MAX_CHARS = 1500; 

function App() {
  // Tracks the text the user has typed/pasted into the input area
  const [inputText, setInputText] = useState("");
  // Stores the generated explanations for each tier separately.
  // Using an object means previously generated tiers are preserved when switching levels -
  // the user can switch between Beginner and Intermediate without re-fetching either.
  const [outputs, setOutputs] = useState({
    beginner: "",
    intermediate: "",
    advanced: "",
  });
  // Tracks which tier button is currently selected, controlling which explanation is displayed
  const [selectedLevel, setSelectedLevel] = useState(null);
  // Controls whether the tier buttons are shown - they only appear after the first
  // generation, following the constructivist principle of building from the ground up
  const [hasGenerated, setHasGenerated] = useState(false);
  // Tracks which tier is currently being fetched, used to show loading state
  // and disable buttons to prevent duplicate requests during generation
  const [loadingLevel, setLoadingLevel] = useState(null);
  // Sends a POST request to the Express backend for a specific tier level.
  // Called both by handleGenerate (which triggers beginner automatically)
  // and directly by the tier buttons when the user switches levels.
  async function generateForLevel(level) {
    // Guard clauses - validate input before making any API calls
    if (!inputText.trim()) {
      alert("Please paste some text first.");
      return;
    }
    // Enforce the 1500-character limit - the alert message also reinforces
    // the "one concept at a time" study habit the tool is designed to encourage
    if (inputText.length > MAX_CHARS) {
      alert(`Please limit input to ${MAX_CHARS} characters. Break your notes into smaller concepts for better explanations.`);
      return;
    }
    // Update state to reflect that generation has started for this level
    setHasGenerated(true);
    setSelectedLevel(level);
    setLoadingLevel(level);

    try {
      // POST the user's text and chosen level to the backend API.
      // The backend constructs the tier-specific prompt and calls Ollama.
      const response = await fetch("http://localhost:3001/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText, level }),
      });

      const data = await response.json();
      console.log("API response:", data);
      // Handle non-2xx HTTP responses from the backend separately
      if (!response.ok) {
        console.error("Backend error:", data);
        alert(data?.error || "Backend error");
        return;
      }
      // Merge the new explanation into the outputs object using the spread operator,
      // preserving any previously generated tier explanations so they aren't lost
      setOutputs((prev) => ({
        ...prev,
        [level]: data.explanation,
      }));
    } catch (error) {
      // Catches network errors or unexpected failures (e.g. Ollama not running)
      console.error(error);
      alert("Something went wrong generating the explanation.");
    } finally {
      // Always clear the loading state, whether the request succeeded or failed
      setLoadingLevel(null);
    }
  }
  // Called when the main "Generate Explanation" button is clicked.
  // Resets all previous outputs and automatically generates the beginner
  // explanation first - consistent with constructivist principles of
  // starting from foundational understanding before progressing upward
  function handleGenerate() {
    if (!inputText.trim()) {
      alert("Please paste some text first.");
      return;
    }

    if (inputText.length > MAX_CHARS) {
      alert(`Please limit input to ${MAX_CHARS} characters. Break your notes into smaller concepts for better explanations.`);
      return;
    }

    // Clear any previously generated outputs so old content isn't shown
    // alongside a newly submitted concept
    setOutputs({ beginner: "", intermediate: "", advanced: "" });
    setSelectedLevel("beginner");
    generateForLevel("beginner");
  }
  // Renders the explanation output panel below the tier buttons.
  // Shows a loading message while fetching, the generated explanation when ready,
  // or a prompt to click a button if no level has been selected yet.
  function renderOutput() {
    if (!selectedLevel) return null;

    const text = outputs[selectedLevel];

    return (
      // Output panel - bordered box with a dark background to visually separate
      // the explanation from the input area, maintaining clear visual hierarchy
      <div style={{ 
        border: "1px solid #ccc", 
        padding: "1.5rem", 
        marginTop: "1rem",
        borderRadius: "8px",
        backgroundColor: "#1e1e1e"
      }}>
        {/* Capitalise the tier name for the heading - e.g. "beginner" - "Beginner Level" */}
        <h2 style={{ marginTop: 0 }}>
          {selectedLevel.charAt(0).toUpperCase() + selectedLevel.slice(1)} Level
        </h2>
        {/* whiteSpace: pre-wrap preserves any line breaks in the AI-generated explanation */}
        <p style={{ lineHeight: "1.6", whiteSpace: "pre-wrap" }}>
          {loadingLevel === selectedLevel
            ? "Generating explanation..."
            : text || "Click a level button to generate an explanation."}
        </p>
      </div>
    );
  }
  // Dynamically computes the inline style for each tier button based on its current state.
  // Active tier gets a blue border; tiers with cached content get a slightly lighter background.
  // All buttons dim (opacity 0.6) during any loading state to signal they are temporarily unavailable.
  function levelButtonStyle(level) {
    const isActive = selectedLevel === level;
    const hasContent = outputs[level] !== "";

    return {
      borderRadius: "8px",
      border: isActive ? "2px solid #646cff" : "1px solid #444", // Blue border highlights the selected tier
      padding: "0.6em 1.2em",
      fontSize: "1em",
      fontWeight: 500,
      fontFamily: "inherit",
      backgroundColor: hasContent ? "#2a2a2a" : "#1a1a1a", // Slightly lighter background signals a cached explanation exists
      cursor: "pointer",
      opacity: loadingLevel ? 0.6 : 1, // Dim all buttons while any generation is in progress
      transition: "all 0.2s ease",
    };
  }

  const charCount = inputText.length;
  const isOverLimit = charCount > MAX_CHARS;
  // percentUsed drives the progress bar width and colour transitions
  const percentUsed = (charCount / MAX_CHARS) * 100;

  return (
    <div style={{ padding: "2rem", maxWidth: "900px", width: "100%", margin: "0 auto" }}>
      <h1>Tiered Text Explainer</h1>
      {/* Subtitle provides immediate context for new users without cluttering the interface */}
      <p style={{ color: "#888", marginTop: "0.5rem" }}>
        Break down complex study notes into beginner, intermediate, and advanced explanations
      </p>

      <div style={{ position: "relative", marginTop: "1.5rem" }}>
        <textarea
          rows="10"
          style={{ 
            width: "100%", 
            padding: "0.75rem",
            fontSize: "1em",
            fontFamily: "inherit",
            borderRadius: "8px",
            // Red border when over the limit gives immediate visual feedback -
            // part of the three-stage UI feedback system described in my dissertation
            border: isOverLimit ? "2px solid #ff4444" : "1px solid #444",
            backgroundColor: "#1a1a1a",
            color: "#fff",
            resize: "vertical" // Allows the user to resize the textarea vertically if needed
          }}
          placeholder="Paste your study notes here (up to 1500 characters - about 2-3 paragraphs)..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
        />
        <div style={{ 
          display: "flex", 
          justifyContent: "space-between", 
          alignItems: "center",
          marginTop: "0.5rem",
          fontSize: "0.9em"
        }}>
          {/* Nudges users toward focused, single-concept input - reinforcing
              the spaced repetition and deliberate practice study habits the
              tool is designed to encourage (Sweller, 2024; Faudzi et al., 2024) */}
          <span style={{ color: "#888", fontStyle: "italic" }}>
            💡 Tip: Focus on one concept or topic for best results
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            {/* Progress bar track */}
            <div style={{ 
              width: "100px", 
              height: "6px", 
              backgroundColor: "#333", 
              borderRadius: "3px",
              overflow: "hidden"
            }}>
              {/* Progress bar fill - implements the three-stage colour system:
                  blue (normal) - amber (>80% used) - red (over limit).
                  This provides calm, incremental feedback without alarming the user
                  until the limit is genuinely exceeded, aligned with Nielsen's
                  usability heuristics (Yin, Hashim and Ariffin, 2024)*/}
              <div style={{ 
                width: `${Math.min(percentUsed, 100)}%`, // Caps at 100% so the bar doesn't overflow
                height: "100%", 
                backgroundColor: isOverLimit ? "#ff4444" : percentUsed > 80 ? "#ffaa00" : "#646cff",
                transition: "all 0.3s ease" // Smooth colour and width transitions keep the feedback calm
              }} />
            </div>
            {/* Numeric counter - turns red when over the limit to reinforce the visual warning */}
            <span style={{ color: isOverLimit ? "#ff4444" : "#888", minWidth: "90px", textAlign: "right" }}>
              {charCount}/{MAX_CHARS}
            </span>
          </div>
        </div>
      </div>
              {/* Main generate button 
          Disabled and greyed out when over the character limit or while a
          generation is already in progress, preventing duplicate requests */}
      <button
        style={{ 
          marginTop: "1rem",
          padding: "0.75em 2em",
          fontSize: "1em",
          fontWeight: 600,
          borderRadius: "8px",
          border: "none",
          // Grey background when disabled signals unavailability without being harsh
          backgroundColor: isOverLimit ? "#666" : "#646cff",
          color: "#fff",
          cursor: isOverLimit || loadingLevel ? "not-allowed" : "pointer",
          opacity: isOverLimit || loadingLevel ? 0.5 : 1
        }}
        onClick={handleGenerate}
        disabled={loadingLevel !== null || isOverLimit}
      >
        {/* Button label updates during loading to keep the user informed of progress */}
        {loadingLevel ? "Generating..." : "Generate Explanation"}
      </button>
        {/* Tier buttons (shown only after first generation) */}
      {hasGenerated && (
        <div style={{ marginTop: "2rem" }}>
          <p style={{ marginBottom: "0.75rem", color: "#888" }}>
            Choose a difficulty level:
          </p>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {/* Colour-coded emoji indicators provide an immediate,
                intuitive signal of difficulty without requiring text labels alone -
                supporting accessibility and reducing cognitive load  */}
            <button
              onClick={() => generateForLevel("beginner")}
              style={levelButtonStyle("beginner")}
              disabled={loadingLevel !== null}
            >
              🟢 Beginner
            </button>

            <button
              onClick={() => generateForLevel("intermediate")}
              style={levelButtonStyle("intermediate")}
              disabled={loadingLevel !== null}
            >
              🟡 Intermediate
            </button>

            <button
              onClick={() => generateForLevel("advanced")}
              style={levelButtonStyle("advanced")}
              disabled={loadingLevel !== null}
            >
              🔴 Advanced
            </button>
          </div>
        </div>
      )}
    {/* Renders the explanation output panel for the currently selected tier */}
      {renderOutput()}
    </div>
  );
}

export default App;