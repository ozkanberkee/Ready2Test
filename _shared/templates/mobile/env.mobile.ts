import path from 'node:path';
import dotenv from 'dotenv';
// .env is loaded relative to this file (<test_dir>/lib/support → <test_dir>/.env), not to the cwd.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * TEMPLATE — nobetci/_shared/templates/mobile/env.mobile.ts → <hub>/<test_dir>/lib/support/env.ts
 * Test environment of a mobile hub (_shared/mobile.md §5). Values come from .env and are never printed.
 * Getters throw on a missing value; playwright.config.ts never reads them (test-standards §7.2 rule 1).
 */
const need = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`Missing precondition: environment variable ${name} is not set (see .env.example)`);
  return v;
};

export const env = {
  /** Backend API as the hub reaches it (test data, server-side checks). */
  get API_BASE_URL() { return need('API_BASE_URL'); },
  /** The same server as the app on the device reaches it (Android emulator: 10.0.2.2, iOS simulator: localhost). */
  get APP_SERVER_URL() { return need('APP_SERVER_URL'); },
  get APPIUM_URL() { return process.env.APPIUM_URL || 'http://127.0.0.1:4723'; },
  get ANDROID_DEVICE() { return process.env.ANDROID_DEVICE || 'emulator-5554'; },
  get APK_PATH() { return need('APK_PATH'); },
  /** iOS (macOS only): simulator build (.app) and simulator name. */
  get IOS_APP_PATH() { return need('IOS_APP_PATH'); },
  get IOS_DEVICE_NAME() { return process.env.IOS_DEVICE_NAME || 'iPhone 15'; },
  get IOS_PLATFORM_VERSION() { return process.env.IOS_PLATFORM_VERSION || undefined; },
  RUN_ID: process.env.RUN_ID ?? Date.now().toString(36),
};
