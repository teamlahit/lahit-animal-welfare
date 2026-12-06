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

export default {
  name: variant === 'production' ? 'LAHIT Connect' : `LAHIT Connect (${variant})`,
  slug: 'lahit-connect',
  version: '0.1.0',
  scheme: identifier,
  plugins: ['expo-router'],
  android: { package: identifier },
  ios: { bundleIdentifier: identifier },
};
