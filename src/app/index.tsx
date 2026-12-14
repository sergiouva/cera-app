// Launcher: abrir cada red y activar o desactivar sus filtros.
// Diseño provisional: la estética de cera vendrá más adelante.

import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { filtersForSite, SITES, SiteId } from '@/filters/filters';
import { useSettings } from '@/settings/settings';

const SITE_ORDER: SiteId[] = ['instagram', 'youtube'];

export default function Launcher() {
  const { settings, loaded, setFilter } = useSettings();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {SITE_ORDER.map((siteId) => {
        const site = SITES[siteId];
        return (
          <View key={siteId} style={styles.card}>
            <Pressable
              style={({ pressed }) => [styles.openButton, pressed && styles.pressed]}
              disabled={!loaded}
              onPress={() => router.push({ pathname: '/web/[site]', params: { site: siteId } })}
            >
              <Text style={styles.openButtonText}>Abrir {site.name}</Text>
            </Pressable>

            {filtersForSite(siteId).map((filter) => (
              <View key={filter.id} style={styles.filterRow}>
                <View style={styles.filterText}>
                  <Text style={styles.filterLabel}>{filter.label}</Text>
                  <Text style={styles.filterDescription}>{filter.description}</Text>
                </View>
                <Switch
                  value={settings.filters[filter.id]}
                  disabled={!loaded}
                  onValueChange={(v) => setFilter(filter.id, v)}
                />
              </View>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  card: { borderWidth: 1, borderColor: '#ddd', borderRadius: 12, padding: 16, gap: 12 },
  openButton: { backgroundColor: '#333', borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  pressed: { opacity: 0.7 },
  openButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  filterText: { flex: 1 },
  filterLabel: { fontSize: 16 },
  filterDescription: { fontSize: 13, color: '#666' },
});
