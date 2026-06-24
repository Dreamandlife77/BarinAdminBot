import { Telegraf, Markup } from "telegraf";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

// =====================
// DATABASE CONNECT
// =====================
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ MongoDB Error:", err));

// =====================
// MISSION MODEL
// =====================
const missionSchema = new mongoose.Schema({
  date: String,
  code: String,
  missions: [String],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const MissionModel = mongoose.model("Mission", missionSchema);

// =====================
// BOT INIT
// =====================
const bot = new Telegraf(process.env.BOT_TOKEN);

// =====================
// MEMORY STATE
// =====================
const state = {};

// =====================
// START PANEL
// =====================
bot.start((ctx) => {
  const id = ctx.from.id;

  state[id] = {};

  return ctx.reply(
    "🤖 BARIN ADMIN PANEL",
    Markup.inlineKeyboard([
      [Markup.button.callback("➕ Create Daily Mission", "CREATE")],
      [Markup.button.callback("📋 View Missions", "VIEW")],
    ])
  );
});

// =====================
// MAIN PANEL (SAFE REUSE)
// =====================
function showMainPanel(ctx) {
  return ctx.reply(
    "🤖 BARIN ADMIN PANEL",
    Markup.inlineKeyboard([
      [Markup.button.callback("➕ Create Daily Mission", "CREATE")],
      [Markup.button.callback("📋 View Missions", "VIEW")],
    ])
  );
}

// =====================================================
// 🟢 NEW: GET NEXT 10 DAYS + FILTER EXISTING
// =====================================================
async function getAvailableDates() {
  const today = new Date();

  const existing = await MissionModel.find({}, "date");
  const existingDates = existing.map((m) => m.date);

  const buttons = [];

  for (let i = 0; i < 10; i++) {
    const d = new Date();
    d.setDate(today.getDate() + i);

    const date = d.toISOString().split("T")[0];

    if (existingDates.includes(date)) continue;

    buttons.push(
      Markup.button.callback(date, `date_${date}`)
    );
  }

  return buttons;
}

// =====================
// CREATE FLOW (UPDATED ONLY CALENDAR)
// =====================
bot.action("CREATE", async (ctx) => {
  const id = ctx.from.id;

  state[id] = {
    mode: "create",
    step: "date",
    data: { missions: [] },
  };

  const buttons = await getAvailableDates();

  if (buttons.length === 0) {
    return ctx.reply("❌ No available dates");
  }

  return ctx.reply(
    "📅 SELECT DATE (NEXT 10 DAYS)",
    Markup.inlineKeyboard(buttons.map((b) => [b]))
  );
});

// =====================
// DATE SELECT (UNCHANGED)
// =====================
bot.action(/date_(.+)/, (ctx) => {
  const id = ctx.from.id;
  const user = state[id];

  if (!user) return;

  user.data.date = ctx.match[1];
  user.step = "code";

  return ctx.reply("🔑 Send Daily Code (or type skip)");
});

// =====================
// TEXT HANDLER (UNCHANGED)
// =====================
bot.on("text", (ctx) => {
  const id = ctx.from.id;
  const user = state[id];

  if (!user) return;

  const text = ctx.message.text;

  if (user.step === "code") {
    user.data.code = text === "skip" ? null : text;
    user.step = "missions";

    return ctx.reply(
      "🧩 SEND MISSIONS (Number is reward of XP, Barin. Just write numbers)\n\nExample:\nDaily Login\nTap Iron 300,30,50\nRead Quiz,45,30"
    );
  }

  if (user.step === "missions") {
    user.data.missions = text.split("\n").map((m) => m.trim());
    user.step = "preview";

    return showPreview(ctx, id);
  }

  if (user.step === "edit_date") {
    user.data.date = text;
    user.step = "preview";
    return showPreview(ctx, id);
  }

  if (user.step === "edit_code") {
    user.data.code = text;
    user.step = "preview";
    return showPreview(ctx, id);
  }

  if (user.step === "edit_missions") {
    user.data.missions = text.split("\n").map((m) => m.trim());
    user.step = "preview";
    return showPreview(ctx, id);
  }
});

// =====================
// PREVIEW (UNCHANGED)
// =====================

function formatMissionLine(mission, index) {
  // Split mission
  const parts = mission.split(",");

  const title = parts[0]?.trim() || "Mission";

  // If it's Daily Login → NO XP/BARIN formatting
  if (title.toLowerCase().includes("daily login")) {
    return `${index + 1}. ${title}`;
  }

  // For other missions → XP + BARIN formatting
  const xp = parts[1]?.trim() || "0";
  const barin = parts[2]?.trim() || "0";

  return `${index + 1}. ${title}, XP: ${xp}, BARIN: ${barin}`;
}

function showPreview(ctx, id) {
  const data = state[id].data;

  return ctx.reply(
`📋 MISSION PREVIEW

📅 DATE: ${data.date}
🔑 CODE: ${data.code || "N/A"}

🧩 MISSIONS:

${data.missions
  .map((m, i) => formatMissionLine(m, i))
  .join("\n")}

Choose action:`,
    Markup.inlineKeyboard([
      [Markup.button.callback("✅ CONFIRM", "CONFIRM")],
      [Markup.button.callback("✏️ EDIT", "EDIT")],
      [Markup.button.callback("❌ CANCEL", "CANCEL")],
    ])
  );
}
// =====================
// CONFIRM → SAVE + RETURN PANEL (FIXED)
// =====================
bot.action("CONFIRM", async (ctx) => {
  const id = ctx.from.id;

  const data = state[id]?.data;

  if (!data) return ctx.reply("❌ No data found");

  try {
    await MissionModel.create(data);

    delete state[id];

    await ctx.reply("🎉 MISSION SAVED SUCCESSFULLY!");

    // ✅ BACK TO MAIN PANEL (NEW REQUIREMENT)
    return showMainPanel(ctx);

  } catch (err) {
    console.log(err);
    return ctx.reply("❌ Database save failed");
  }
});

// =====================
// CANCEL (UNCHANGED)
// =====================
bot.action("CANCEL", (ctx) => {
  const id = ctx.from.id;

  delete state[id];

  ctx.reply("❌ Mission cancelled");

  return showMainPanel(ctx);
});

// =====================
// EDIT MENU (UNCHANGED)
// =====================
bot.action("EDIT", (ctx) => {
  const id = ctx.from.id;

  state[id].step = "edit_menu";

  return ctx.reply(
    "✏️ WHAT DO YOU WANT TO EDIT?",
    Markup.inlineKeyboard([
      [Markup.button.callback("📅 Date", "edit_date")],
      [Markup.button.callback("🔑 Code", "edit_code")],
      [Markup.button.callback("🧩 Missions", "edit_missions")],
    ])
  );
});

// =====================
// EDIT DATE (UNCHANGED)
// =====================
bot.action("edit_date", async (ctx) => {
  const id = ctx.from.id;

  state[id].step = "edit_date";

  const buttons = await getAvailableDates();

  return ctx.reply(
    "📅 SELECT NEW DATE (NEXT 10 DAYS)",
    Markup.inlineKeyboard(buttons.map((b) => [b]))
  );
});

// =====================
// EDIT CODE (UNCHANGED)
// =====================
bot.action("edit_code", (ctx) => {
  const id = ctx.from.id;

  state[id].step = "edit_code";

  return ctx.reply("🔑 Send new daily code");
});

// =====================
// EDIT MISSIONS (UNCHANGED)
// =====================
bot.action("edit_missions", (ctx) => {
  const id = ctx.from.id;

  state[id].step = "edit_missions";

  return ctx.reply("🧩 Send missions again (one per line)");
});

// =====================
// VIEW MISSIONS (FULL DETAILS UPDATED)
// =====================
bot.action("VIEW", async (ctx) => {
  const missions = await MissionModel.find().sort({ createdAt: -1 });

  if (!missions.length) {
    return ctx.reply("📭 No missions found");
  }

  const text = missions
    .map((m, i) => {
      return `📌 MISSION #${i + 1}

📅 DATE: ${m.date}
🔑 CODE: ${m.code || "N/A"}

🧩 MISSIONS:
${m.missions.map((x, j) => `  ${j + 1}. ${x}`).join("\n")}`;
    })
    .join("\n\n----------------------\n\n");

  return ctx.reply(text);
});

// =====================
bot.launch();
console.log("🚀 BARIN ADMIN BOT RUNNING");

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));