const variant = process.env.APP_VARIANT ?? 'development';
const identifiers = {
  development: 'org.lahitanimalwelfare.connect.dev',
  preview: 'org.lahitanimalwelfare.connect.preview',
  production: 'org.lahitanimalwelfare.connect',
};

const identifier = identifiers[variant];

if (!Object.hasOwn(identifiers, variant)) {
  throw new Error('APP_VARIANT must be development, preview, or production.');
}

if (variant === 'production' && process.env.EXPO_PUBLIC_API_BASE_URL?.trim() !== 'https://lahitanimalwelfaregroup.com/api/mobile/v1/') {
  throw new Error('Production builds require the live LAHIT HTTPS API URL.');
}

export default {
  name: variant === 'production' ? 'LAHIT Connect' : `LAHIT Connect (${variant})`,
  slug: 'lahit-connect',
  version: '0.1.4',
  icon: './assets/lahit.png',
  splash: {
    image: './assets/lahit.png',
    resizeMode: 'contain',
    backgroundColor: '#f4f6ef',
  },
  scheme: identifier,
  plugins: [
    'expo-router',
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
    versionCode: 5,
    allowBackup: false,
    ...(variant === 'development' ? {} : { blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW'] }),
  },
  ios: { bundleIdentifier: identifier },
};
