import { config } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), ".env");
if (existsSync(envPath)) {
  config({ path: envPath });
}

async function seed() {
  console.log("🌱 Starting seed...");

  // Use dynamic imports so dotenv runs FIRST and loads DATABASE_URL
  const { db } = await import("../client");
  const { users, branches, languages } = await import("../schema");
  const { eq } = await import("drizzle-orm");
  const bcrypt = await import("bcryptjs");

  // 1. Seed Languages
  console.log("  - Seeding languages...");
  await db
    .insert(languages)
    .values([
      { code: "am", name: "Amharic", nativeName: "አማርኛ", isActive: true },
      { code: "en", name: "English", nativeName: "English", isActive: true },
      { code: "om", name: "Afaan Oromoo", nativeName: "Afaan Oromoo", isActive: true },
    ])
    .onConflictDoNothing();

  // 2. Seed a Default Branch (needed for the admin user)
  console.log("  - Seeding default branch...");
  await db
    .insert(branches)
    .values({
      code: "HQ",
      names: { en: "Awash Head Office", am: "አዋሽ ዋና መስሪያ ቤት" },
      isActive: true,
    })
    .onConflictDoNothing();

  const [defaultBranch] = await db.select().from(branches).limit(1);

  if (!defaultBranch) {
    throw new Error("Failed to find or create a default branch.");
  }

  // 3. Seed Admin User (requires explicit initial password & enforces password rotation on first login)
  console.log("  - Seeding admin user...");

  const adminUsername =
    process.env.INITIAL_ADMIN_USERNAME?.trim() || "admin";
  const adminEmail =
    process.env.INITIAL_ADMIN_EMAIL?.trim() || "admin@awash.example";
  const adminFullName =
    process.env.INITIAL_ADMIN_FULL_NAME?.trim() || "System Admin";

  const existingAdmin = await db
    .select()
    .from(users)
    .where(eq(users.username, adminUsername))
    .limit(1);

  if (existingAdmin.length === 0) {
    const initialPassword =
      process.env.INITIAL_ADMIN_PASSWORD?.trim() ||
      process.env.SEED_ADMIN_PASSWORD?.trim() ||
      "";
    if (initialPassword.length < 16) {
      throw new Error(
        "INITIAL_ADMIN_PASSWORD (or SEED_ADMIN_PASSWORD) must be set to at least 16 characters before running db:seed.",
      );
    }

    const passwordHash = await bcrypt.default.hash(initialPassword, 12);

    await db.insert(users).values({
      username: adminUsername,
      email: adminEmail,
      fullName: adminFullName,
      passwordHash,
      role: "admin",
      branchId: defaultBranch.id,
      preferredLang: "am",
      isActive: true,
      mustChangePassword: true,
    });

    console.log(
      `    ✅ Admin user created (username: ${adminUsername}, mustChangePassword: true)`,
    );
  } else {
    console.log(`    ⏭️ Admin user (${adminUsername}) already exists, skipping.`);
  }

  console.log("✅ Seed completed successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Seed failed:");
  console.error(err);
  process.exit(1);
});