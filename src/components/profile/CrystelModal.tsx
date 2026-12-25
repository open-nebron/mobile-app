import * as React from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, HardDrive, Sparkles, Wallet, X } from 'lucide-react-native';
import { CrystalBadge } from '@/components/profile/CrystalBadge';
import { plansApi, ZENUXS_WALLET_URL, type NebronPlan } from '@/lib/plans-api';

export function CrystelModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [billing, setBilling] = React.useState<'monthly' | 'yearly'>('monthly');
  const [buyingId, setBuyingId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['my-plan-status'],
    queryFn: () => plansApi.getMyPlan(),
    enabled: visible,
    staleTime: 10_000,
  });

  const handlePurchase = async (plan: NebronPlan) => {
    if (plan.id === 'free') return;
    setFeedback(null);
    setBuyingId(plan.id);
    try {
      const res = await plansApi.purchase(plan.id, billing);
      setFeedback({
        type: 'ok',
        text: `${res.planName} active${
          res.driveBoostGb > 0 ? ` · +${res.driveBoostGb} GB Drive` : ''
        } · Wallet ₹${res.walletBalance}`,
      });
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
        queryClient.invalidateQueries({ queryKey: ['user'] }),
      ]);
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Purchase failed. Please try again.',
      });
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: '#070709',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            borderTopWidth: 1,
            borderColor: '#27272a',
            maxHeight: '90%',
            paddingBottom: 24,
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 18,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderColor: '#1f1f26',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CrystalBadge plan="crystel" size={22} />
              <View>
                <Text style={{ color: '#fafafa', fontSize: 16, fontWeight: '700' }}>
                  Nebron Crystel
                </Text>
                <Text style={{ color: '#a1a1aa', fontSize: 11 }}>
                  Crystal badge, profile theme &amp; Drive storage
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            {isLoading || !data ? (
              <View style={{ paddingVertical: 40, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color="#a855f7" />
                <Text style={{ color: '#a1a1aa', fontSize: 13 }}>Loading plans…</Text>
              </View>
            ) : (
              <>
                {/* Wallet Strip */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#0e0e12',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#27272a',
                    padding: 12,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Wallet size={16} color="#10b981" />
                    <Text style={{ color: '#a1a1aa', fontSize: 12 }}>Wallet</Text>
                    <Text style={{ color: '#fafafa', fontSize: 14, fontWeight: '700' }}>
                      {data.wallet.connected ? `₹${data.wallet.balance.toFixed(2)}` : 'Offline'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => Linking.openURL(ZENUXS_WALLET_URL).catch(() => undefined)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: '#18181b',
                      borderWidth: 1,
                      borderColor: '#27272a',
                      borderRadius: 7,
                      paddingHorizontal: 9,
                      paddingVertical: 5,
                    }}
                  >
                    <Text style={{ color: '#e4e4e7', fontSize: 11, fontWeight: '600' }}>
                      Top up
                    </Text>
                    <ExternalLink size={11} color="#71717a" />
                  </Pressable>
                </View>

                {/* Billing toggle */}
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: '#111116',
                    borderRadius: 10,
                    padding: 3,
                    borderWidth: 1,
                    borderColor: '#27272a',
                  }}
                >
                  {(['monthly', 'yearly'] as const).map((b) => (
                    <Pressable
                      key={b}
                      onPress={() => setBilling(b)}
                      style={{
                        flex: 1,
                        paddingVertical: 7,
                        borderRadius: 7,
                        alignItems: 'center',
                        backgroundColor: billing === b ? '#f4f4f5' : 'transparent',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: billing === b ? '#09090b' : '#a1a1aa',
                          textTransform: 'capitalize',
                        }}
                      >
                        {b}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {feedback ? (
                  <View
                    style={{
                      borderRadius: 10,
                      padding: 11,
                      borderWidth: 1,
                      borderColor:
                        feedback.type === 'ok'
                          ? 'rgba(16,185,129,0.4)'
                          : 'rgba(244,63,94,0.4)',
                      backgroundColor:
                        feedback.type === 'ok'
                          ? 'rgba(16,185,129,0.1)'
                          : 'rgba(244,63,94,0.1)',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: feedback.type === 'ok' ? '#6ee7b7' : '#fda4af',
                      }}
                    >
                      {feedback.text}
                    </Text>
                  </View>
                ) : null}

                {data.plans.map((plan) => {
                  const price =
                    billing === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
                  const isCurrent = data.planId === plan.id;
                  const isCrystel = plan.id === 'crystel';
                  const isLite = plan.id === 'crystel_lite';
                  const driveGb = Number(plan.limits?.zenuxsDriveBoostGb ?? 0);
                  const boosts = Number(plan.limits?.includedBoosts ?? 0);
                  const shortWallet =
                    plan.id !== 'free' && data.wallet.connected && data.wallet.balance < price;

                  return (
                    <View
                      key={plan.id}
                      style={{
                        backgroundColor: isCrystel ? '#120d1d' : isLite ? '#0b121a' : '#0c0c10',
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: isCrystel
                          ? 'rgba(168,85,247,0.5)'
                          : isLite
                          ? 'rgba(56,189,248,0.35)'
                          : '#27272a',
                        padding: 15,
                        gap: 10,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                          <CrystalBadge plan={plan.id} size={22} showEmpty />
                          <View>
                            <Text style={{ color: '#fafafa', fontSize: 15, fontWeight: '700' }}>
                              {plan.name}
                            </Text>
                            <Text style={{ color: '#71717a', fontSize: 11 }}>
                              {isCrystel ? 'Full perks' : isLite ? 'Essential perks' : 'Standard'}
                            </Text>
                          </View>
                        </View>
                        {isCurrent ? (
                          <View
                            style={{
                              backgroundColor: isCrystel
                                ? 'rgba(168,85,247,0.2)'
                                : isLite
                                ? 'rgba(56,189,248,0.2)'
                                : '#27272a',
                              borderRadius: 99,
                              paddingHorizontal: 9,
                              paddingVertical: 3,
                            }}
                          >
                            <Text
                              style={{
                                color: isCrystel ? '#d8b4fe' : isLite ? '#7dd3fc' : '#d4d4d8',
                                fontSize: 10,
                                fontWeight: '700',
                              }}
                            >
                              Active
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={{ color: '#fafafa', fontSize: 24, fontWeight: '800' }}>
                        {price === 0 ? 'Free' : `₹${price}`}
                        {price > 0 ? (
                          <Text style={{ fontSize: 12, fontWeight: '500', color: '#71717a' }}>
                            /{billing === 'yearly' ? 'yr' : 'mo'}
                          </Text>
                        ) : null}
                      </Text>

                      {driveGb > 0 || boosts > 0 ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {driveGb > 0 ? (
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                backgroundColor: 'rgba(56,189,248,0.12)',
                                borderRadius: 6,
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                              }}
                            >
                              <HardDrive size={12} color="#38bdf8" />
                              <Text style={{ color: '#7dd3fc', fontSize: 11, fontWeight: '600' }}>
                                +{driveGb} GB Drive
                              </Text>
                            </View>
                          ) : null}
                          {boosts > 0 ? (
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                backgroundColor: 'rgba(168,85,247,0.14)',
                                borderRadius: 6,
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                              }}
                            >
                              <Sparkles size={12} color="#c084fc" />
                              <Text style={{ color: '#d8b4fe', fontSize: 11, fontWeight: '600' }}>
                                {boosts} Boosts
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}

                      <View style={{ gap: 6 }}>
                        {plan.features.map((feat, idx) => (
                          <View
                            key={idx}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
                          >
                            <Check
                              size={13}
                              color={isCrystel ? '#c084fc' : isLite ? '#38bdf8' : '#71717a'}
                            />
                            <Text style={{ color: '#d4d4d8', fontSize: 12, flex: 1 }}>{feat}</Text>
                          </View>
                        ))}
                      </View>

                      {plan.id === 'free' ? null : shortWallet ? (
                        <Pressable
                          onPress={() => Linking.openURL(ZENUXS_WALLET_URL).catch(() => undefined)}
                          style={{
                            borderWidth: 1,
                            borderColor: '#3f3f46',
                            borderRadius: 10,
                            paddingVertical: 10,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ color: '#fafafa', fontSize: 13, fontWeight: '700' }}>
                            Add ₹{(price - data.wallet.balance).toFixed(0)} to Wallet
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          disabled={buyingId !== null}
                          onPress={() => void handlePurchase(plan)}
                          style={{
                            backgroundColor: isCrystel ? '#9333ea' : '#0284c7',
                            borderRadius: 10,
                            paddingVertical: 11,
                            alignItems: 'center',
                            opacity: buyingId !== null ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700' }}>
                            {buyingId === plan.id
                              ? 'Processing…'
                              : isCurrent
                              ? `Extend · ₹${price}`
                              : isCrystel && data.planId === 'crystel_lite'
                              ? `Upgrade · ₹${price}`
                              : `Get ${plan.name} · ₹${price}`}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
