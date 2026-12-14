// Abre Instagram o YouTube en un WebView con los filtros activos.

import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import {
  ShouldStartLoadRequest,
  WebView,
  WebViewHandle,
  WebViewMessageEvent,
} from '@/components/WebView';
import { activeFilters, blockingFilter, FILTERS, SITES, SiteId } from '@/filters/filters';
import { buildInjection, InjectionMessage } from '@/filters/injection';
import { useSettings } from '@/settings/settings';

const NOTICE_MS = 2500;
const WEB_SCHEMES = /^(https?|about|blob|data|javascript):/i;

// Solo en desarrollo: aparece en la terminal de `npx expo start`.
function log(...args: unknown[]) {
  if (__DEV__) console.log('[cera]', ...args);
}

export default function WebScreen() {
  const { site: siteParam } = useLocalSearchParams<{ site: string }>();
  const site = SITES[siteParam as SiteId];
  const { settings } = useSettings();

  const webRef = useRef<WebViewHandle>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filters = useMemo(
    () => (site ? activeFilters(site.id, settings.filters) : []),
    [site, settings.filters],
  );
  const script = useMemo(() => (site ? buildInjection(site, filters, __DEV__) : ''), [site, filters]);

  const showNotice = useCallback((filterId: string) => {
    const filter = FILTERS.find((f) => f.id === filterId);
    setNotice(`cera ha bloqueado: ${filter ? filter.label.replace(/^Ocultar /, '') : filterId}`);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  // Botón atrás de Android: primero navega hacia atrás dentro de la web.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) {
        webRef.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  // Cargas de página completas (no cubre la navegación interna de la web: de eso
  // se encarga el script inyectado).
  const onShouldStartLoad = useCallback(
    (req: ShouldStartLoadRequest) => {
      if (!site) return false;
      // Evita que la web abra la app oficial (intent://, instagram://, vnd.youtube://...),
      // pero deja pasar los esquemas internos del navegador (about:blank en iframes, blob:, data:...).
      if (!WEB_SCHEMES.test(req.url)) {
        log('bloqueado (esquema)', req.url);
        return false;
      }
      const filter = blockingFilter(site, filters, req.url);
      if (filter) {
        log('bloqueado (filtro)', req.url);
        showNotice(filter.id);
        return false;
      }
      log('carga', req.url, req.isTopFrame === false ? '(iframe)' : '');
      return true;
    },
    [site, filters, showNotice],
  );

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data) as InjectionMessage;
        if (msg.type === 'nav') {
          log('url interna', msg.url);
        } else if (msg.type === 'overlays') {
          log('capas en', msg.path + '\n  ' + (msg.overlays.join('\n  ') || '(ninguna)'));
        } else if (msg.type === 'tiles') {
          log('enlaces en', msg.path + '\n  ' + msg.tiles.join('\n  '));
        } else if (msg.type === 'blocked') {
          log('bloqueado (script)', msg.filterId, msg.path);
          showNotice(msg.filterId);
        }
      } catch {
        // Mensaje que no es nuestro: se ignora.
      }
    },
    [showNotice],
  );

  if (!site) {
    return (
      <View style={styles.center}>
        <Text>Sitio desconocido: {String(siteParam)}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: site.name }} />
      <WebView
        ref={webRef}
        source={{ uri: site.homeUrl }}
        // En Android la inyección "antes de cargar" no es 100 % fiable, así que
        // el mismo script se inyecta también al terminar cada carga.
        injectedJavaScriptBeforeContentLoaded={script}
        injectedJavaScript={script}
        onLoadEnd={() => webRef.current?.injectJavaScript(script)}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStartLoad}
        onNavigationStateChange={(nav) => {
          log('navegación', nav.url, nav.loading ? '(cargando)' : '');
          setCanGoBack(nav.canGoBack);
        }}
        // Sesión: cookies y almacenamiento activados de forma explícita.
        domStorageEnabled
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        allowsInlineMediaPlayback
        style={styles.container}
      />
      {notice && (
        <View style={styles.notice} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notice: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  noticeText: { color: '#fff' },
});
