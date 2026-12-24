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

const BUNDLED_OROVA_LOGO = require('../../assets/orova-logo.png');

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
  const [remoteLogoFailed, setRemoteLogoFailed] = useState(false);
  const exitStartedRef = useRef(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const crestScale = useRef(new Animated.Value(0.72)).current;
  const crestOpacity = useRef(new Animated.Value(0)).current;
  const outerRingScale = useRef(new Animated.Value(0.88)).current;
  const outerRingOpacity = useRef(new Animated.Value(0.28)).current;
  const innerRingScale = useRef(new Animated.Value(0.95)).current;
  const innerRingOpacity = useRef(new Animated.Value(0.4)).current;
  const textTranslateY = useRef(new Animated.Value(18)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const badgeOpacity = useRef(new Animated.Value(0)).current;
  const barProgress = useRef(new Animated.Value(0.08)).current;

  useEffect(() => {
    setRemoteLogoFailed(false);
  }, [logoUrl]);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(crestScale, {
        toValue: 1,
        friction: 6,
        tension: 62,
        useNativeDriver: true,
      }),
      Animated.timing(crestOpacity, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(200),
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
      Animated.sequence([
        Animated.delay(380),
        Animated.timing(badgeOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(barProgress, {
        toValue: 1,
        duration: 1750,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(outerRingScale, {
            toValue: 1.24,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(outerRingOpacity, {
            toValue: 0.08,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(innerRingScale, {
            toValue: 1.1,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(innerRingOpacity, {
            toValue: 0.18,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(outerRingScale, {
            toValue: 0.92,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(outerRingOpacity, {
            toValue: 0.28,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(innerRingScale, {
            toValue: 0.96,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(innerRingOpacity, {
            toValue: 0.36,
            duration: 1050,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    pulseAnim.start();

    const timer = setTimeout(() => {
      setMinDurationPassed(true);
    }, 1850);

    return () => {
      clearTimeout(timer);
      pulseAnim.stop();
    };
  }, [
    badgeOpacity,
    barProgress,
    crestOpacity,
    crestScale,
    innerRingOpacity,
    innerRingScale,
    outerRingOpacity,
    outerRingScale,
    textOpacity,
    textTranslateY,
  ]);

  useEffect(() => {
    if (!readyToExit || !minDurationPassed || exitStartedRef.current) return;
    exitStartedRef.current = true;

    Animated.parallel([
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 360,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(containerScale, {
        toValue: 1.03,
        duration: 360,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      onFinish();
    });
  }, [readyToExit, minDurationPassed, containerOpacity, containerScale, onFinish]);

  const logoSource = logoUrl && !remoteLogoFailed ? { uri: logoUrl } : BUNDLED_OROVA_LOGO;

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
      <StatusBar barStyle="dark-content" />

      {/* Subtle Burgundy top architectural accent */}
      <View style={styles.topAccentBar} />

      <View style={styles.centerBlock}>
        <View style={styles.crestStage}>
          <Animated.View
            style={[
              styles.outerRing,
              {
                opacity: outerRingOpacity,
                transform: [{ scale: outerRingScale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.innerRing,
              {
                opacity: innerRingOpacity,
                transform: [{ scale: innerRingScale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.logoMedallion,
              {
                opacity: crestOpacity,
                transform: [{ scale: crestScale }],
              },
            ]}
          >
            <Image
              source={logoSource}
              style={styles.logoImage}
              resizeMode="contain"
              onError={() => setRemoteLogoFailed(true)}
            />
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
          <Text style={styles.brandTitle}>{(brandName || 'OROVA').toUpperCase()}</Text>
          <Text style={styles.brandSubtitle}>
            {tagline || 'PURE • NATURAL • TRUSTED'}
          </Text>
        </Animated.View>

        <Animated.View style={[styles.rolePill, { opacity: badgeOpacity }]}>
          <View style={styles.roleDot} />
          <Text style={styles.roleText}>ADMIN & OPERATIONS PORTAL</Text>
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

      <View style={styles.footerWrap}>
        <View style={styles.footerRule} />
        <Text style={styles.footerTag}>OROVA Artisanal Dehydrated Foods</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    zIndex: 999,
  },
  topAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    backgroundColor: COLORS.burgundy,
  },
  centerBlock: {
    alignItems: 'center',
    width: '100%',
  },
  crestStage: {
    width: 224,
    height: 224,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  outerRing: {
    position: 'absolute',
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 1.5,
    borderColor: '#B57B56',
    backgroundColor: 'rgba(181, 123, 86, 0.08)',
  },
  innerRing: {
    position: 'absolute',
    width: 178,
    height: 178,
    borderRadius: 89,
    borderWidth: 1.5,
    borderColor: 'rgba(84, 27, 43, 0.25)',
  },
  logoMedallion: {
    width: 162,
    height: 162,
    borderRadius: 81,
    backgroundColor: COLORS.white,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    shadowColor: COLORS.burgundyDark,
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandCopy: {
    alignItems: 'center',
    marginBottom: 14,
  },
  brandTitle: {
    color: COLORS.burgundy,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    textAlign: 'center',
  },
  brandSubtitle: {
    color: '#7A543E',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginTop: 5,
    textAlign: 'center',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.burgundy,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 24,
  },
  roleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E6B89C',
  },
  roleText: {
    color: COLORS.cream,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  progressTrack: {
    width: 156,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(84, 27, 43, 0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.burgundy,
  },
  footerWrap: {
    position: 'absolute',
    bottom: 32,
    alignItems: 'center',
    gap: 8,
  },
  footerRule: {
    width: 36,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#C99B7C',
  },
  footerTag: {
    color: '#7C6C65',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
});
