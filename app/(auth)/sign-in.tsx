import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { Text } from '../../src/design-system/Text';
import { Button } from '../../src/design-system/Button';
import { colors, space, radii } from '../../src/design-system/tokens';

type Step = 'phone' | 'otp' | 'email' | 'email-otp';

const COUNTRY_CODES = [
  { flag: '🇱🇷', code: '+231', country: 'Liberia' },
  { flag: '🇸🇱', code: '+232', country: 'Sierra Leone' },
  { flag: '🇬🇭', code: '+233', country: 'Ghana' },
  { flag: '🇳🇬', code: '+234', country: 'Nigeria' },
  { flag: '🇨🇮', code: '+225', country: "Côte d'Ivoire" },
];

export default function SignInScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('phone');
  const [countryIdx, setCountryIdx] = useState(0);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const country = COUNTRY_CODES[countryIdx];
  const fullPhone = `${country.code}${phone.replace(/\D/g, '')}`;

  async function sendOTP() {
    if (phone.length < 7) {
      Alert.alert('Enter your phone number');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: fullPhone });
    setLoading(false);
    if (error) {
      // Phone auth may not be configured yet — offer email fallback
      if (error.message.toLowerCase().includes('provider')) {
        setStep('email');
      } else {
        Alert.alert('Error', error.message);
      }
    } else {
      setStep('otp');
    }
  }

  async function verifyOTP() {
    if (otp.length < 6) {
      Alert.alert('Enter the 6-digit code');
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.verifyOtp({
      phone: fullPhone,
      token: otp,
      type: 'sms',
    });
    setLoading(false);
    if (error) {
      Alert.alert('Invalid code', error.message);
    } else {
      router.replace('/(tabs)');
    }
  }

  async function sendEmailOTP() {
    if (!email.includes('@')) {
      Alert.alert('Enter a valid email address');
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.functions.invoke('send-otp', {
      body: { email: email.trim().toLowerCase() },
    });
    setLoading(false);
    if (error || data?.error) {
      const msg: string = data?.error ?? error?.message ?? '';
      if (msg.includes('wait')) {
        Alert.alert('Slow down', msg);
      } else {
        Alert.alert('Could not send code', 'Check your email address and try again.');
      }
    } else {
      setStep('email-otp');
    }
  }

  async function verifyEmailOTP() {
    if (otp.length < 6) {
      Alert.alert('Enter the 6-digit code from your email');
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.functions.invoke('verify-otp', {
      body: { email: email.trim().toLowerCase(), code: otp.trim() },
    });
    setLoading(false);

    if (error) {
      // Network / function unreachable
      Alert.alert('Connection error', 'Could not reach the server. Check your connection and try again.');
      return;
    }

    if (!data?.ok) {
      // Distinguish between wrong code (user's fault) and session error (our fault)
      if (data?.error_type === 'OTP_INVALID') {
        Alert.alert('Invalid code', data.error ?? 'The code is incorrect or has expired. Request a new one.');
      } else {
        // SESSION_ERROR or USER_ERROR — show the real error so we can debug
        Alert.alert('Sign in error', data?.error ?? 'Something went wrong. Please try again.');
      }
      return;
    }

    // Edge function returned real JWT tokens — just store them
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    if (sessionError) {
      Alert.alert('Sign in error', sessionError.message);
    } else {
      router.replace('/(tabs)');
    }
  }

  return (
    <View style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            {/* Back */}
            <Pressable
              onPress={() => {
                if (step === 'phone') router.back();
                else if (step === 'otp') setStep('phone');
                else if (step === 'email-otp') { setOtp(''); setStep('email'); }
                else setStep('phone');
              }}
              style={styles.back}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Text variant="bodyMed" color="rgba(251,246,236,0.8)">← Back</Text>
            </Pressable>

            <View style={styles.content}>
              {/* Header */}
              <Text variant="headline" color={colors.paper} style={{ marginBottom: space[2] }}>
                {step === 'phone'     && "What's your number?"}
                {step === 'otp'       && 'Enter the code'}
                {step === 'email'     && 'Sign in with email'}
                {step === 'email-otp' && 'Check your email'}
              </Text>
              <Text variant="body" color="rgba(251,246,236,0.65)" style={{ marginBottom: space[6] }}>
                {step === 'phone'     && "We'll send a one-time code to your phone."}
                {step === 'otp'       && `We texted a 6-digit code to ${fullPhone}.`}
                {step === 'email'     && "We'll send a 6-digit code to your inbox."}
                {step === 'email-otp' && `Enter the 6-digit code we sent to ${email}.`}
              </Text>

              {/* ── PHONE STEP ── */}
              {step === 'phone' && (
                <>
                  {/* Country code picker (simple scrollable row) */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginBottom: space[3] }}
                  >
                    <View style={styles.countryRow}>
                      {COUNTRY_CODES.map((c, i) => (
                        <Pressable
                          key={c.code}
                          onPress={() => setCountryIdx(i)}
                          style={[
                            styles.countryChip,
                            countryIdx === i && styles.countryChipSelected,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${c.country} ${c.code}`}
                        >
                          <Text variant="body">{c.flag}</Text>
                          <Text
                            variant="captionMed"
                            color={countryIdx === i ? colors.ink : 'rgba(251,246,236,0.7)'}
                          >
                            {c.code}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>

                  {/* Phone input */}
                  <View style={styles.inputRow}>
                    <View style={styles.dialCode}>
                      <Text variant="bodyMed" color={colors.paper}>{country.flag} {country.code}</Text>
                    </View>
                    <TextInput
                      style={styles.input}
                      value={phone}
                      onChangeText={setPhone}
                      placeholder="Phone number"
                      placeholderTextColor="rgba(251,246,236,0.35)"
                      keyboardType="phone-pad"
                      returnKeyType="done"
                      onSubmitEditing={sendOTP}
                      accessibilityLabel="Phone number"
                    />
                  </View>

                  <Button
                    label="Send code"
                    fullWidth
                    loading={loading}
                    onPress={sendOTP}
                    style={styles.cta}
                  />

                  <Pressable onPress={() => setStep('email')} style={styles.altLink}>
                    <Text variant="captionMed" color="rgba(251,246,236,0.5)">
                      Use email instead
                    </Text>
                  </Pressable>
                </>
              )}

              {/* ── OTP STEP ── */}
              {step === 'otp' && (
                <>
                  <TextInput
                    style={[styles.input, styles.otpInput]}
                    value={otp}
                    onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    placeholderTextColor="rgba(251,246,236,0.25)"
                    keyboardType="number-pad"
                    returnKeyType="done"
                    maxLength={6}
                    autoFocus
                    onSubmitEditing={verifyOTP}
                    accessibilityLabel="One-time code"
                  />
                  <Button
                    label="Verify"
                    fullWidth
                    loading={loading}
                    onPress={verifyOTP}
                    style={styles.cta}
                  />
                  <Pressable onPress={() => { setOtp(''); sendOTP(); }} style={styles.altLink}>
                    <Text variant="captionMed" color="rgba(251,246,236,0.5)">
                      Resend code
                    </Text>
                  </Pressable>
                </>
              )}

              {/* ── EMAIL STEP ── */}
              {step === 'email' && (
                <>
                  <TextInput
                    style={[styles.input, { marginBottom: space[4] }]}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="your@email.com"
                    placeholderTextColor="rgba(251,246,236,0.35)"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="done"
                    onSubmitEditing={sendEmailOTP}
                    accessibilityLabel="Email address"
                  />
                  <Button
                    label="Send code"
                    fullWidth
                    loading={loading}
                    onPress={sendEmailOTP}
                    style={styles.cta}
                  />
                </>
              )}

              {/* ── EMAIL OTP STEP ── */}
              {step === 'email-otp' && (
                <>
                  <TextInput
                    style={[styles.input, styles.otpInput]}
                    value={otp}
                    onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    placeholderTextColor="rgba(251,246,236,0.25)"
                    keyboardType="number-pad"
                    returnKeyType="done"
                    maxLength={6}
                    autoFocus
                    onSubmitEditing={verifyEmailOTP}
                    accessibilityLabel="Email verification code"
                  />
                  <Button
                    label="Verify"
                    fullWidth
                    loading={loading}
                    onPress={verifyEmailOTP}
                    style={styles.cta}
                  />
                  <Pressable onPress={() => { setOtp(''); sendEmailOTP(); }} style={styles.altLink}>
                    <Text variant="captionMed" color="rgba(251,246,236,0.5)">
                      Resend code
                    </Text>
                  </Pressable>
                </>
              )}

              {/* Dev skip — remove before store release */}
              <Pressable
                onPress={() => router.replace('/(tabs)')}
                style={[styles.altLink, { marginTop: space[6] }]}
                accessibilityRole="button"
                accessibilityLabel="Skip sign in (development only)"
              >
                <Text variant="label" color="rgba(251,246,236,0.2)">
                  SKIP (DEV ONLY)
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.terra },
  scroll: { flexGrow: 1 },
  back: { paddingHorizontal: space[5], paddingTop: space[3], paddingBottom: space[2] },
  content: { paddingHorizontal: space[5], paddingTop: space[2] },
  countryRow: { flexDirection: 'row', gap: space[2] },
  countryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.pill,
    backgroundColor: 'rgba(251,246,236,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.15)',
  },
  countryChipSelected: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251,246,236,0.12)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.2)',
    marginBottom: space[4],
    overflow: 'hidden',
  },
  dialCode: {
    paddingHorizontal: space[4],
    paddingVertical: 16,
    borderRightWidth: 1,
    borderRightColor: 'rgba(251,246,236,0.15)',
  },
  input: {
    flex: 1,
    paddingHorizontal: space[4],
    paddingVertical: 16,
    color: colors.paper,
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    backgroundColor: 'rgba(251,246,236,0.12)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.2)',
    marginBottom: space[4],
  },
  otpInput: {
    fontSize: 32,
    textAlign: 'center',
    letterSpacing: 14,
    fontFamily: 'JetBrainsMono_500Medium',
    marginBottom: space[5],
  },
  cta: { backgroundColor: colors.gold },
  altLink: { alignItems: 'center', marginTop: space[4] },
});
