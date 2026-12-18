import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { COLORS } from '../theme';

interface AnimatedSplashProps {
  logoUrl?: string;
  brandName: string;
  tagline?: string;
  readyToExit: boolean;
  onFinish: () => void;
}

export function AnimatedSplash({
  logoUrl,
  brandName,
  tagline,
  readyToExit,
  onFinish,
}: AnimatedSplashProps) {
  const [minDurationPassed, setMinDurationPassed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const exitStartedRef = useRef(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const crestScale = useRef(new Animated.Value(0.68)).current;
  const crestOpacity = useRef(new Animated.Value(0)).current;
  const haloScale = useRef(new Animated.Value(0.9)).current;
  const haloOpacity = useRef(new Animated.Value(0.18)).current;
  const textTranslateY = useRef(new Animated.Value(18)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const barProgress = useRef(new Animated.Value(0.12)).current;

  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  useEffect(() => {
    // 1. Entrance spring + brand reveal + loading progress sweep
    Animated.parallel([
      Animated.spring(crestScale, {
        toValue: 1,
        friction: 6,
        tension: 65,
        useNativeDriver: true,
      }),
      Animated.timing(crestOpacity, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.timing(textTranslateY, {
            toValue: 0,
            duration: 500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.timing(barProgress, {
        toValue: 1,
        duration: 1550,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Gentle continuous breathing glow halo while loading
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 1.18,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.36,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 0.94,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.14,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    pulseAnim.start();

    const timer = setTimeout(() => {
      setMinDurationPassed(true);
    }, 1650);

    return () => {
      clearTimeout(timer);
      pulseAnim.stop();
    };
  }, [barProgress, crestOpacity, crestScale, haloOpacity, haloScale, textOpacity, textTranslateY]);

  useEffect(() => {
    if (!readyToExit || !minDurationPassed || exitStartedRef.current) return;
    exitStartedRef.current = true;

    Animated.parallel([
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 340,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(containerScale, {
        toValue: 1.04,
        duration: 340,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      onFinish();
    });
  }, [readyToExit, minDurationPassed, containerOpacity, containerScale, onFinish]);

  const initials = (brandName || 'OR')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          opacity: containerOpacity,
          transform: [{ scale: containerScale }],
        },
      ]}
    >
      <StatusBar barStyle="light-content" />

      <View style={styles.centerBlock}>
        <View style={styles.crestStage}>
          <Animated.View
            style={[
              styles.haloRing,
              {
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.logoCard,
              {
                opacity: crestOpacity,
                transform: [{ scale: crestScale }],
              },
            ]}
          >
            {logoUrl && !logoFailed ? (
              <Image
                source={{ uri: logoUrl }}
                style={styles.logoImage}
                resizeMode="contain"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <View style={styles.fallbackCrest}>
                <Text style={styles.fallbackText}>{initials || 'OR'}</Text>
              </View>
            )}
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.brandCopy,
            {
              opacity: textOpacity,
              transform: [{ translateY: textTranslateY }],
            },
          ]}
        >
          <Text style={styles.brandTitle}>{brandName || 'OROVA'}</Text>
          <Text style={styles.brandSubtitle}>
            {tagline || 'ADMIN & PRODUCTION OPERATIONS'}
          </Text>
        </Animated.View>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                transform: [{ scaleX: barProgress }],
              },
            ]}
          />
        </View>
      </View>

      <Text style={styles.footerTag}>Crafted for OROVA Management</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    zIndex: 999,
  },
  centerBlock: {
    alignItems: 'center',
    width: '100%',
  },
  crestStage: {
    width: 170,
    height: 170,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  haloRing: {
    position: 'absolute',
    width: 152,
    height: 152,
    borderRadius: 42,
    backgroundColor: COLORS.cream,
  },
  logoCard: {
    width: 124,
    height: 124,
    borderRadius: 32,
    backgroundColor: COLORS.cream,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  fallbackCrest: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    color: COLORS.cream,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 2,
  },
  brandCopy: {
    alignItems: 'center',
    marginBottom: 26,
  },
  brandTitle: {
    color: COLORS.cream,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 3,
    textAlign: 'center',
  },
  brandSubtitle: {
    color: 'rgba(245, 239, 229, 0.78)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    marginTop: 6,
    textAlign: 'center',
  },
  progressTrack: {
    width: 150,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 239, 229, 0.22)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.cream,
  },
  footerTag: {
    position: 'absolute',
    bottom: 34,
    color: 'rgba(245, 239, 229, 0.58)',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
});
