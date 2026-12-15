import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { workspace, useValley, useScreenStyles, type, type Palette, makeWorkspaceHeading } from '../../components/theme';
import { canKeepCachedRead, publicSiteUrl, requestPublicApi } from '../../lib/api';
import { publicReadCache } from '../../lib/read-cache';

type Animal = {
  _id: string;
  name: string;
  type: string;
  breed: string;
  age: string;
  gender: string;
  description: string;
  image?: string;
  vaccinated?: boolean;
  neutered?: boolean;
  status: 'available' | 'pending';
};

function photoUrl(image?: string) {
  if (!image) return null;
  try {
    const url = new URL(publicSiteUrl(image) || image);
    if (url.protocol === 'https:' || (__DEV__ && url.protocol === 'http:')) return url.href;
  } catch {
    return null;
  }
  return null;
}

export default function AdoptionScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const workspaceHeading = useScreenStyles(makeWorkspaceHeading);
  const router = useRouter();
  const [animals, setAnimals] = useState<Animal[]>(() => publicReadCache.peek<Animal[]>('animals') || []);
  const [loading, setLoading] = useState(() => publicReadCache.peek('animals') === undefined);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    const cached = publicReadCache.peek<Animal[]>('animals');
    if (cached) setAnimals(cached);
    setLoading(!cached);
    setError('');
    void publicReadCache.load('animals', 60000, async () => {
      const { data } = await requestPublicApi<{ data: Animal[] }>('animals');
      if (!Array.isArray(data)) throw new Error('Adoption listings unavailable');
      return data;
    }).then((data) => {
      if (active) setAnimals(data);
    }).catch((cause) => {
      if (active && (!cached || !canKeepCachedRead(cause))) setError('The adoption listings could not load. Please try again.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [reload]));

  return (
    <SafeAreaView style={styles.page}>
      <WorkspaceHeader title="Adoption" backLabel="Back to home" onBack={() => router.canGoBack() ? router.back() : router.replace('/')} />
      <FlatList
        contentContainerStyle={styles.content}
        data={loading || error ? [] : animals}
        keyExtractor={(animal) => animal._id}
        initialNumToRender={4}
        windowSize={5}
        ListHeaderComponent={(
          <View>
            <Text accessibilityRole="header" style={workspaceHeading.title}>Animals for adoption</Text>
            <Text style={workspaceHeading.subtitle}>Meet the animals looking for a home.</Text>
          </View>
        )}
        ListEmptyComponent={loading ? <ActivityIndicator color={colors.forest} style={styles.loader} /> : error ? (
          <View style={[styles.card, styles.details]}>
            <Text accessibilityRole="alert" style={styles.copy}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { publicReadCache.invalidate('animals'); setReload((value) => value + 1); }} style={styles.enquiry}>
              <Text style={styles.enquiryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.empty}>There are no animals listed right now. You can still send a general enquiry.</Text>
          </View>
        )}
        renderItem={({ item: animal }) => {
          const image = photoUrl(animal.image);
          const care = [animal.vaccinated && 'Vaccinated', animal.neutered && 'Neutered'].filter(Boolean).join(' · ');
          return (
            <View style={styles.card}>
              {image ? <Image accessibilityLabel={`Photo of ${animal.name}`} source={{ uri: image }} style={styles.photo} /> : null}
              <View style={styles.details}>
                <Text accessibilityRole="header" style={styles.name}>{animal.name}</Text>
                <Text style={styles.meta}>{[animal.type, animal.breed, animal.age, animal.gender].filter(Boolean).join(' · ')}</Text>
                <Text style={styles.copy}>{animal.description}</Text>
                {care ? <Text style={styles.meta}>{care}</Text> : null}
                {animal.status === 'available' ? (
                  <Pressable accessibilityRole="button" style={styles.apply} onPress={() => router.push({ pathname: '/adoption/apply', params: { animalId: animal._id, animalName: animal.name } })}>
                    <Text style={styles.applyText}>Apply to adopt {animal.name}</Text>
                  </Pressable>
                ) : <Text style={styles.pending}>Adoption application pending</Text>}
              </View>
            </View>
          );
        }}
        ListFooterComponent={(
          <Pressable accessibilityRole="button" onPress={() => router.push('/adoption/apply')} style={styles.generalEnquiry}>
            <Text style={styles.enquiryText}>Send a general adoption enquiry</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: workspace.gutter, paddingBottom: 32 },
  generalEnquiry: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  enquiry: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, marginTop: 12, borderWidth: 1, borderColor: colors.forest, borderRadius: 12 },
  enquiryText: { color: colors.forest, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  loader: { marginTop: 24 },
  card: { marginTop: 16, overflow: 'hidden', borderRadius: workspace.cardRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  photo: { width: '100%', aspectRatio: 1.7, backgroundColor: colors.surfaceSoft },
  details: { padding: 17 },
  name: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  meta: { marginTop: 4, color: colors.muted, fontSize: 12, lineHeight: 18 },
  copy: { marginTop: 9, color: colors.body, fontSize: 14, lineHeight: 21 },
  empty: { padding: 17, color: colors.body, fontSize: 14, lineHeight: 21 },
  apply: { marginTop: 12, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.button },
  applyText: { color: colors.white, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  pending: { marginTop: 10, color: colors.amber, fontSize: 12, fontWeight: '800' },
});
