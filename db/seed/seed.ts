import { config } from "dotenv";
config({ path: ".env" });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} must be set to create the initial administrator.`);
  }
  return value;
}

async function seed() {
  console.log("🌱 Starting seed...");
  const adminUsername = required("INITIAL_ADMIN_USERNAME");
  const adminEmail = required("INITIAL_ADMIN_EMAIL").toLowerCase();
  const adminFullName = required("INITIAL_ADMIN_FULL_NAME");
  const adminPassword = required("INITIAL_ADMIN_PASSWORD");

  if (adminPassword.length < 16) {
    throw new Error("INITIAL_ADMIN_PASSWORD must be at least 16 characters.");
  }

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
      // FIX: Added nativeName to satisfy the NOT NULL constraint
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

  // Fetch the branch ID we just created (or find the first available)
  const [defaultBranch] = await db.select().from(branches).limit(1);
  
  if (!defaultBranch) {
    throw new Error("Failed to find or create a default branch.");
  }

  // 3. Seed Admin User
  console.log("  - Seeding admin user...");
  
  // Check if admin already exists to prevent crashing
  const existingAdmin = await db
    .select()
    .from(users)
    .where(eq(users.username, adminUsername))
    .limit(1);

  if (existingAdmin.length === 0) {
    const passwordHash = await bcrypt.default.hash(adminPassword, 12);

    await db.insert(users).values({
      username: adminUsername,
      email: adminEmail,
      fullName: adminFullName,
      passwordHash: passwordHash,
      role: "admin",
      branchId: defaultBranch.id,
      preferredLang: "am",
      isActive: true,
      mustChangePassword: true,
    });

    console.log(`    ✅ Initial admin user created (username: ${adminUsername}); password change is required on first sign-in.`);
  } else {
    console.log("    ⏭️ Admin user already exists, skipping.");
  }

  console.log("✅ Seed completed successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Seed failed:");
  console.error(err);
  process.exit(1);
});