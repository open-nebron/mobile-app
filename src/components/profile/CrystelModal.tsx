import * as React from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, Gem, HardDrive, Sparkles, Wallet, X } from 'lucide-react-native';
import { plansApi, ZENUXS_WALLET_URL, type NebronPlan } from '@/lib/plans-api';

export function CrystelModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const isDark = useColorScheme() === 'dark';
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
        text: `Activated ${res.planName}!${
          res.driveBoostGb > 0 ? ` +${res.driveBoostGb} GB Drive boost active.` : ''
        } Wallet: ₹${res.walletBalance}`,
      });
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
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

  const bg = isDark ? '#0b0b0f' : '#ffffff';
  const cardBg = isDark ? '#141419' : '#f4f4f5';
  const border = isDark ? '#27272a' : '#e4e4e7';
  const textPrimary = isDark ? '#fafafa' : '#09090b';
  const textMuted = isDark ? '#a1a1aa' : '#52525b';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: bg,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            borderTopWidth: 1,
            borderColor: border,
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
              borderColor: border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Gem size={20} color="#a855f7" />
              <View>
                <Text style={{ color: textPrimary, fontSize: 16, fontWeight: '700' }}>
                  Nebron Crystel &amp; Boost
                </Text>
                <Text style={{ color: textMuted, fontSize: 11 }}>
                  Pay directly with Zenuxs Hub Wallet
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={20} color={textMuted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
            {isLoading || !data ? (
              <View style={{ paddingVertical: 40, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color="#a855f7" />
                <Text style={{ color: textMuted, fontSize: 13 }}>
                  Loading plans &amp; Zenuxs Wallet…
                </Text>
              </View>
            ) : (
              <>
                {/* Wallet Card */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: cardBg,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: border,
                    padding: 12,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: 'rgba(16,185,129,0.15)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Wallet size={17} color="#10b981" />
                    </View>
                    <View>
                      <Text style={{ color: textMuted, fontSize: 11 }}>Zenuxs Hub Wallet</Text>
                      <Text style={{ color: textPrimary, fontSize: 15, fontWeight: '700' }}>
                        {data.wallet.connected
                          ? `₹${data.wallet.balance.toFixed(2)}`
                          : 'Unavailable'}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => Linking.openURL(ZENUXS_WALLET_URL).catch(() => undefined)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      borderWidth: 1,
                      borderColor: border,
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <Text style={{ color: textPrimary, fontSize: 12, fontWeight: '600' }}>
                      Add money
                    </Text>
                    <ExternalLink size={12} color={textMuted} />
                  </Pressable>
                </View>

                {/* Monthly / Yearly Toggle */}
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: cardBg,
                    borderRadius: 10,
                    padding: 3,
                  }}
                >
                  {(['monthly', 'yearly'] as const).map((b) => (
                    <Pressable
                      key={b}
                      onPress={() => setBilling(b)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 8,
                        alignItems: 'center',
                        backgroundColor: billing === b ? '#a855f7' : 'transparent',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: billing === b ? '#ffffff' : textMuted,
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
                      padding: 12,
                      borderWidth: 1,
                      borderColor:
                        feedback.type === 'ok'
                          ? 'rgba(16,185,129,0.4)'
                          : 'rgba(244,63,94,0.4)',
                      backgroundColor:
                        feedback.type === 'ok'
                          ? 'rgba(16,185,129,0.12)'
                          : 'rgba(244,63,94,0.12)',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: feedback.type === 'ok' ? '#34d399' : '#fb7185',
                      }}
                    >
                      {feedback.text}
                    </Text>
                  </View>
                ) : null}

                {/* Plan Cards */}
                {data.plans.map((plan) => {
                  const price =
                    billing === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
                  const isCurrent = data.planId === plan.id;
                  const driveGb = Number(plan.limits?.zenuxsDriveBoostGb ?? 0);
                  const boosts = Number(plan.limits?.includedBoosts ?? 0);
                  const shortWallet =
                    plan.id !== 'free' && data.wallet.connected && data.wallet.balance < price;

                  return (
                    <View
                      key={plan.id}
                      style={{
                        backgroundColor: cardBg,
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: plan.highlighted ? `${plan.badgeColor}99` : border,
                        padding: 14,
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
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Gem size={18} color={plan.badgeColor} />
                          <Text style={{ color: textPrimary, fontSize: 15, fontWeight: '700' }}>
                            {plan.name}
                          </Text>
                        </View>
                        {isCurrent ? (
                          <View
                            style={{
                              backgroundColor: 'rgba(16,185,129,0.15)',
                              borderRadius: 99,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                            }}
                          >
                            <Text style={{ color: '#34d399', fontSize: 10, fontWeight: '700' }}>
                              CURRENT
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={{ color: textPrimary, fontSize: 22, fontWeight: '800' }}>
                        {price === 0 ? 'Free' : `₹${price}`}
                        {price > 0 ? (
                          <Text style={{ fontSize: 12, fontWeight: '500', color: textMuted }}>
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
                              <Text style={{ color: '#38bdf8', fontSize: 11, fontWeight: '600' }}>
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
                                backgroundColor: 'rgba(168,85,247,0.12)',
                                borderRadius: 6,
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                              }}
                            >
                              <Sparkles size={12} color="#c084fc" />
                              <Text style={{ color: '#c084fc', fontSize: 11, fontWeight: '600' }}>
                                {boosts} Space Boosts
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}

                      <View style={{ gap: 5 }}>
                        {plan.features.map((feat, idx) => (
                          <View
                            key={idx}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                          >
                            <Check size={13} color={plan.badgeColor} />
                            <Text style={{ color: textMuted, fontSize: 12, flex: 1 }}>{feat}</Text>
                          </View>
                        ))}
                      </View>

                      {plan.id === 'free' ? null : shortWallet ? (
                        <Pressable
                          onPress={() => Linking.openURL(ZENUXS_WALLET_URL).catch(() => undefined)}
                          style={{
                            borderWidth: 1,
                            borderColor: border,
                            borderRadius: 10,
                            paddingVertical: 10,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ color: textPrimary, fontSize: 13, fontWeight: '700' }}>
                            Top up ₹{(price - data.wallet.balance).toFixed(0)} in Wallet
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          disabled={buyingId !== null}
                          onPress={() => void handlePurchase(plan)}
                          style={{
                            backgroundColor: plan.badgeColor,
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
                              ? `Extend · Pay ₹${price}`
                              : `Pay ₹${price} with Wallet`}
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
