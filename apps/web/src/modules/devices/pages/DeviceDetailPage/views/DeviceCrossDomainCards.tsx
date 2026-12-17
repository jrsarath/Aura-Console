import type {
  CommissioningEligibilityDto,
  DeviceDiagnosticsDetailDto,
  DeviceOnboardingSummaryDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Can } from '@/modules/auth';
import { adminFetch } from '@/infrastructure/api/adminApi';

export function DeviceCrossDomainCards({ deviceId }: { deviceId: string }) {
  const queryClient = useQueryClient();

  const onboardingQuery = useQuery({
    queryKey: ['onboarding-summary', deviceId],
    queryFn: () => adminFetch<DeviceOnboardingSummaryDto>(`/onboarding-assets/summary/${deviceId}`),
  });

  const eligibilityQuery = useQuery({
    queryKey: ['commissioning-eligibility', deviceId],
    queryFn: () => adminFetch<CommissioningEligibilityDto>(`/commissioning-sessions/eligibility/${deviceId}`),
  });

  const diagQuery = useQuery({
    queryKey: ['device-diagnostics', deviceId],
    queryFn: () => adminFetch<DeviceDiagnosticsDetailDto>(`/diagnostics/devices/${deviceId}`),
  });

  const generateFixtureMutation = useMutation({
    mutationFn: () =>
      adminFetch('/onboarding-assets/generate', {
        method: 'POST',
        body: JSON.stringify({ deviceId, isTestFixture: true }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['onboarding-summary', deviceId] });
    },
  });

  const startCommissioningMutation = useMutation({
    mutationFn: () =>
      adminFetch('/commissioning-sessions', {
        method: 'POST',
        body: JSON.stringify({ deviceId, controllerId: 'manual-operator' }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['commissioning-eligibility', deviceId] });
      void queryClient.invalidateQueries({ queryKey: ['device-timeline'] });
    },
  });

  const onboarding = onboardingQuery.data;
  const eligibility = eligibilityQuery.data;
  const diag = diagQuery.data;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Onboarding &amp; Label</CardTitle>
          <CardDescription>Matter QR &amp; manual pairing assets.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Label Print Ready</span>
            <Badge variant={onboarding?.readyForLabelPrint ? 'default' : 'secondary'}>
              {onboarding?.readyForLabelPrint ? 'Ready' : 'Blocked'}
            </Badge>
          </div>
          {onboarding?.qrCode?.payload && (
            <code className="rounded bg-muted px-2 py-1 font-mono text-[11px] break-all">
              {onboarding.qrCode.payload}
            </code>
          )}
          {onboarding?.manualCode?.formattedManualCode && (
            <span className="font-mono">{onboarding.manualCode.formattedManualCode}</span>
          )}
          {!onboarding?.readyForLabelPrint && (
            <Can capability="onboarding-assets:write">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={generateFixtureMutation.isPending}
                onClick={() => generateFixtureMutation.mutate()}
              >
                Generate test fixture
              </Button>
            </Can>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Matter Commissioning</CardTitle>
          <CardDescription>Operator-recorded sessions (not controller-verified).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Eligibility</span>
            <Badge variant={eligibility?.eligible ? 'default' : 'secondary'}>
              {eligibility?.eligible ? 'Eligible' : 'Ineligible'}
            </Badge>
          </div>
          {eligibility && eligibility.reasons.length > 0 && (
            <p className="text-muted-foreground">{eligibility.reasons.join(', ')}</p>
          )}
          {eligibility?.eligible && (
            <Can capability="commissioning-sessions:write">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={startCommissioningMutation.isPending}
                onClick={() => startCommissioningMutation.mutate()}
              >
                Request commissioning session
              </Button>
            </Can>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Live Diagnostics</CardTitle>
          <CardDescription>Unauthenticated ESP32 check-in telemetry.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Derived Health</span>
            <Badge variant={diag?.health.healthStatus === 'error' ? 'destructive' : 'secondary'}>
              {diag?.health.healthStatus ?? 'unknown'}
            </Badge>
          </div>
          <div className="text-muted-foreground">
            RSSI: {diag?.latestReport?.rssiDbm !== undefined && diag.latestReport.rssiDbm !== null ? `${diag.latestReport.rssiDbm} dBm` : '—'} · Heap:{' '}
            {diag?.latestReport?.freeHeapBytes !== undefined && diag.latestReport.freeHeapBytes !== null
              ? `${Math.round(diag.latestReport.freeHeapBytes / 1024)} KiB`
              : '—'}
          </div>
          <div className="text-muted-foreground">
            Events recorded: {diag?.recentEvents.length ?? 0}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
