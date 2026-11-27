import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { copy, errorMessage, feeLabels, formatDate, formatMoney, formatTime, requestQuote, statusLabels } from '@nps/shared';
import { api, useSession } from '../../src/session';
import { Button, Feedback, Loading, Screen, Status, styles, words } from '../../src/ui';

export default function DetailsRoute() {
  const session = useSession();
  const { id, submitted } = useLocalSearchParams<{ id: string; submitted?: string }>();
  if (session === undefined) return <Screen><Loading /></Screen>;
  if (!session || !id) return <Redirect href="/" />;
  return <Details key={`${session.user.id}/${id}`} id={id} wasSubmitted={submitted === 'yes'} />;
}
function Pair({ label, value }: { label: string; value: string }) {
  return <View style={styles.between}><Text style={styles.muted}>{label}</Text><Text style={styles.label}>{value}</Text></View>;
}
function Details({ id, wasSubmitted }: { id: string; wasSubmitted: boolean }) {
  const [detail, setDetail] = useState<Awaited<ReturnType<NonNullable<typeof api>['detail']>>>();
  const [notice, setNotice] = useState(wasSubmitted ? copy.submitted : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setDetail(await api!.detail(id)); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setLoading(false); }
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  async function act(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  function decide(accept: boolean) {
    return act(async () => {
      const status = await api!.decide(id, accept);
      setNotice(status === 'expired' ? copy.expired : accept ? copy.accepted : copy.declined);
      await load();
    });
  }
  const row = detail?.row;
  const quote = row ? requestQuote(row) : null;
  return <Screen>
    <Text style={styles.demo}>{copy.demoNotice}</Text>
    <Feedback text={notice} /><Feedback text={error} error />
    {(busy || loading) && <Loading />}
    <Button label={copy.refresh} secondary disabled={busy || loading} onPress={load} />
    {row && <>
      <Text style={styles.title}>{row.provider}</Text><Text style={styles.muted}>{feeLabels[row.fee_type]}</Text>
      <View style={styles.card}>
        <Status value={row.status} />
        <Pair label={copy.amount} value={formatMoney(row.amount, row.currency)} />
        <Pair label={copy.deadline} value={formatDate(row.deadline)} />
        {row.payment_url && /^https:\/\//i.test(row.payment_url) && <Button label={words.officeLink} secondary disabled={busy}
          onPress={() => act(() => Linking.openURL(row.payment_url!))} />}
      </View>
      {quote && <View style={styles.card}>
        <Text style={styles.heading}>{copy.quote}</Text><Text style={styles.demo}>{words.demoQuote}</Text>
        <Pair label={copy.converted} value={formatMoney(quote.fee, 'ETB')} />
        <Pair label={copy.service} value={formatMoney(quote.service, 'ETB')} />
        <Pair label={copy.total} value={formatMoney(quote.total, 'ETB')} />
        <Pair label={copy.expiry} value={formatTime(quote.expires)} />
        {row.status === 'quoted' && <><Button label={copy.accept} disabled={busy || loading} onPress={() => decide(true)} />
          <Button label={copy.decline} secondary disabled={busy || loading} onPress={() => decide(false)} /></>}
      </View>}
      {row.receipt_path && <View style={styles.card}><Text style={styles.heading}>{words.demoReceipt}</Text><Text style={styles.muted}>{words.receiptHint}</Text>
        <Button label={copy.receipt} disabled={busy} onPress={() => act(async () => {
          await Linking.openURL(await api!.receipt(row.receipt_path!));
        })} /></View>}
      <View style={styles.card}><Text style={styles.heading}>{copy.history}</Text>
        {detail.history.map(entry => <View key={entry.id} style={styles.history}>
          <Text style={styles.label}>{statusLabels[entry.status]}</Text><Text style={styles.muted}>{formatTime(entry.created_at)}</Text></View>)}
      </View>
    </>}
  </Screen>;
}
