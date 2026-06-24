import mongoose from "mongoose";

const missionSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
    },
    code: {
      type: String,
      default: null,
    },
    missions: {
      type: [String],
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Mission", missionSchema);