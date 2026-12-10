require("dotenv").config();
const { InferenceClient } = require("@huggingface/inference");

const userStrokes = {};
const hf = new InferenceClient(process.env.HF_TOKEN);
const MODEL_ID = process.env.HF_MODEL || "Xenova/quickdraw-mobilevit-small";

module.exports = function (io) {
  io.on("connection", (socket) => {
    console.log(`User Connected to the drawing room: ${socket.id}`);
    userStrokes[socket.id] = [];

    socket.on("drawing", (data) => {
      socket.broadcast.emit("drawing", data);

      if (data.currentPoint) {
        userStrokes[socket.id].push(data.currentPoint);
      }
    });

    socket.on("stroke_completed", async (data) => {
      try {
        const points = userStrokes[socket.id];
        const imageSnapshot = data.imageSnapshot;
        if (!points || points.length < 5) return;
        if (!imageSnapshot) {
          console.log("No Image Data Received from FRONTEND");
          return;
        }

        const trimmed = imageSnapshot.trim();
        const mimeMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
        const base64 = trimmed.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
        const buffer = Buffer.from(base64, "base64");
        const blob = new Blob([buffer], { type: mimeType });

        let aiSuggestions;
        try {
          const results = await hf.imageClassification({
            model: MODEL_ID,
            inputs: blob,
          });
          aiSuggestions = Array.isArray(results) ? results.slice(0, 1) : [];
        } catch (err) {
          if (err.message?.includes("logits is not iterable")) {
            aiSuggestions = [{ label: "User Doodle", score: 1.0 }];
          } else {
            throw err;
          }
        }

        console.log("AI: ", aiSuggestions);
        socket.emit("ai_prediction", {
          predictions: aiSuggestions,
        });
      } catch (error) {
        console.log("AI analysis", error);
      } finally {
        userStrokes[socket.id] = [];
      }
    });

    socket.on("disconnect", () => {
      delete userStrokes[socket.id];
      console.log(`User disconnected ${socket.id}`);
    });
  });
};
