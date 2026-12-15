const variant = process.env.APP_VARIANT ?? 'development';
const identifiers = {
  development: 'org.lahitanimalwelfare.connect.dev',
  preview: 'org.lahitanimalwelfare.connect.preview',
  production: 'org.lahitanimalwelfare.connect',
};

const identifier = identifiers[variant];
const googleServicesFile = variant === 'preview' || variant === 'production'
  ? process.env.LAHIT_GOOGLE_SERVICES_FILE?.trim()
  : undefined;

if (!Object.hasOwn(identifiers, variant)) {
  throw new Error('APP_VARIANT must be development, preview, or production.');
}

if (variant === 'production' && process.env.EXPO_PUBLIC_API_BASE_URL?.trim() !== 'https://lahitanimalwelfaregroup.com/api/mobile/v1/') {
  throw new Error('Production builds require the live LAHIT HTTPS API URL.');
}
if (variant === 'preview' && process.env.EXPO_PUBLIC_API_BASE_URL?.trim() !== 'https://lahit-mobile-staging.vercel.app/api/mobile/v1/') {
  throw new Error('Staging builds require the LAHIT staging HTTPS API URL.');
}

if (variant === 'production' && !googleServicesFile) {
  throw new Error('Production requires LAHIT_GOOGLE_SERVICES_FILE for Android push notifications.');
}

export default {
  name: variant === 'preview' ? 'LAHIT Connect Staging' : variant === 'production' ? 'LAHIT Connect' : 'LAHIT Connect (development)',
  slug: 'lahit-connect',
  version: { development: '1.0.0', preview: '1.2.3', production: '1.2.3' }[variant],
  extra: {
    pushSettings: variant !== 'development',
    firebaseConfigured: !!googleServicesFile,
    updateChecks: variant === 'production',
  },
  icon: './assets/lahit.png',
  splash: {
    image: './assets/lahit.png',
    resizeMode: 'contain',
    backgroundColor: '#f4f6ef',
  },
  scheme: identifier,
  plugins: [
    'expo-router',
    'expo-font',
    ['expo-notifications', { color: '#18553d', defaultChannel: 'team-messages' }],
    ['expo-camera', {
      cameraPermission: 'LAHIT uses the camera when you choose to take a rescue photo.',
      microphonePermission: false,
      recordAudioAndroid: false,
      barcodeScannerEnabled: false,
    }],
    ['expo-image-picker', {
      photosPermission: 'LAHIT uses photos you choose as evidence for a rescue report or field update.',
      cameraPermission: 'LAHIT uses the camera when you choose to take rescue evidence.',
      microphonePermission: false,
    }],
    ['expo-location', {
      locationWhenInUsePermission: 'LAHIT uses your current location only when you tap Use current location on a rescue report.',
      isAndroidBackgroundLocationEnabled: false,
      isIosBackgroundLocationEnabled: false,
    }],
  ],
  android: {
    package: identifier,
    versionCode: { development: 9, preview: 16, production: 16 }[variant],
    allowBackup: false,
    ...(googleServicesFile ? { googleServicesFile } : {}),
    ...(variant === 'development' ? {} : { blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ] }),
  },
  ios: { bundleIdentifier: identifier },
};
