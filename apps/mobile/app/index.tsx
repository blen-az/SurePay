import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { copy, errorMessage, feeLabels, formatDate, formatMoney, type RequestRow } from '@nps/shared';
import { api, client, useSession } from '../src/session';
import { Button, Feedback, Input, Loading, Screen, Status, styles, words } from '../src/ui';

export default function Home() {
  const session = useSession();
  if (session === undefined) return <Screen><Loading /></Screen>;
  if (!session) return <SignIn />;
  return <Requests key={session.user.id} applicantId={session.user.id} />;
}
function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setBusy(true); setError('');
    try {
      const result = await client!.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <Screen><Text style={styles.title}>{words.access}</Text><Text style={styles.muted}>{words.loginHelp}</Text>
    <Text style={styles.demo}>{copy.demoNotice}</Text><Feedback text={error || (!client ? words.setup : '')} error />
    <View style={styles.card}><Input label={copy.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} editable={!busy} />
      <Input label={copy.password} secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} editable={!busy} />
      <Button label={copy.signIn} disabled={busy || !client || !email.trim() || !password} onPress={submit} />{busy && <Loading />}
    </View>
  </Screen>;
}

function Requests({ applicantId }: { applicantId: string }) {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [admin, setAdmin] = useState<boolean>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const role = await api!.isAdmin();
      setAdmin(role);
      if (!role) setRows(await api!.list(applicantId));
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setLoading(false); }
  }, [applicantId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return <Screen>
    <Text style={styles.demo}>{copy.demoNotice}</Text>
    <View style={styles.between}><Text style={styles.title}>{copy.requests}</Text>
      <Button label={copy.signOut} secondary onPress={async () => {
        const result = await client!.auth.signOut();
        if (result.error) setError(result.error.message);
      }} /></View>
    {admin === false && <Button label={copy.newRequest} onPress={() => router.push('/new')} />}
    {!admin && <Button label={copy.refresh} secondary disabled={loading} onPress={load} />}
    <Feedback text={error} error />
    {loading && <Loading />}
    {admin === true && <Text style={styles.muted}>{words.admin}</Text>}
    {!loading && !error && admin === false && (rows.length ? rows.map(row => <Pressable accessibilityRole="button"
      key={row.id} style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={() => router.push({ pathname: '/requests/[id]', params: { id: row.id } })}>
      <View style={styles.between}><Status value={row.status} /><Text style={styles.label}>{formatMoney(row.amount, row.currency)}</Text></View>
      <Text style={styles.heading}>{row.provider}</Text><Text style={styles.muted}>{feeLabels[row.fee_type]}</Text>
      <Text style={styles.muted}>{copy.deadline} · {formatDate(row.deadline)}</Text>
    </Pressable>) : <View style={styles.card}><Text style={styles.muted}>{copy.empty}</Text></View>)}
  </Screen>;
}
