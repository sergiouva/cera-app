// Tipos propios para react-native-webview.
//
// Por qué existe: los .d.ts de react-native-webview 14.0.1 importan
// `NativeMethodsMixin`, `UIManagerStatic` y `react-native/Libraries/Types/CodegenTypes`,
// que React Native 0.88 ya no exporta. TypeScript acaba tratando las props del
// componente como `never`. En tiempo de ejecución el componente funciona igual;
// esto solo declara las props que usamos. Quitar cuando la librería actualice sus tipos.

import type { ComponentType, Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

export interface WebViewHandle {
  goBack(): void;
  injectJavaScript(script: string): void;
}

export interface ShouldStartLoadRequest {
  url: string;
  isTopFrame?: boolean;
}

export interface WebViewNavigation {
  url: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
}

export interface WebViewMessageEvent {
  nativeEvent: { data: string };
}

export interface WebViewProps {
  ref?: Ref<WebViewHandle>;
  source: { uri: string };
  injectedJavaScriptBeforeContentLoaded?: string;
  injectedJavaScript?: string;
  onLoadEnd?: () => void;
  onMessage?: (event: WebViewMessageEvent) => void;
  onShouldStartLoadWithRequest?: (req: ShouldStartLoadRequest) => boolean;
  onNavigationStateChange?: (nav: WebViewNavigation) => void;
  allowsInlineMediaPlayback?: boolean;
  /** Android. Por defecto true. */
  domStorageEnabled?: boolean;
  /** Android. Por defecto true. */
  thirdPartyCookiesEnabled?: boolean;
  /** iOS/macOS. Por defecto false. */
  sharedCookiesEnabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const WebView = RNWebView as unknown as ComponentType<WebViewProps>;
