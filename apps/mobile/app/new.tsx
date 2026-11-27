import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { copy, currencies, emptyDraft, errorMessage, feeLabels, feeTypes, type RequestDraft } from '@nps/shared';
import { api, useSession } from '../src/session';
import { Button, Choices, Feedback, Input, Loading, Screen, styles, words } from '../src/ui';

export default function NewRequest() {
  const session = useSession();
  const [draft, setDraft] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef('');
  const inFlight = useRef(false);

  function field<K extends keyof RequestDraft>(name: K, value: RequestDraft[K]) {
    key.current = '';
    setDraft(previous => ({ ...previous, [name]: value }));
  }
  async function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError('');
    try {
      key.current ||= randomUUID();
      const id = await api!.submit(draft, key.current);
      router.replace({ pathname: '/requests/[id]', params: { id, submitted: 'yes' } });
    } catch (failure) { setError(errorMessage(failure)); }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (session === undefined) return <Screen><Loading /></Screen>;
  if (!session) return <Redirect href="/" />;
  return <Screen><Text style={styles.title}>{copy.newRequest}</Text><Text style={styles.muted}>{words.requestHint}</Text>
    <Feedback text={error} error />
    <View style={styles.card}>
      <Input label={copy.provider} maxLength={160} placeholder={words.providerHint} value={draft.provider} editable={!busy} onChangeText={value => field('provider', value)} />
      <Choices label={copy.feeType} values={feeTypes} names={feeLabels} value={draft.fee_type} disabled={busy} onChange={value => field('fee_type', value)} />
      <Input label={copy.amount} placeholder="0.00" keyboardType="decimal-pad" value={draft.amount} editable={!busy} onChangeText={value => field('amount', value)} />
      <Choices label={copy.currency} values={currencies} value={draft.currency} disabled={busy} onChange={value => field('currency', value)} />
      <Input label={copy.deadline} placeholder={words.dateHint} autoCorrect={false} maxLength={10} value={draft.deadline} editable={!busy} onChangeText={value => field('deadline', value)} />
      <Input label={copy.paymentUrl} placeholder="https://" keyboardType="url" autoCapitalize="none" value={draft.payment_url} editable={!busy} onChangeText={value => field('payment_url', value)} />
      <Button label={copy.submit} disabled={busy} onPress={submit} />
      {busy && <Loading />}
    </View>
  </Screen>;
}
