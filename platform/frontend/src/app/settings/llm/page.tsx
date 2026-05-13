"use client";

import { archestraApiSdk, type archestraApiTypes } from "@shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalDocsLink } from "@/components/external-docs-link";
import { LlmModelPicker } from "@/components/llm-model-picker";
import { WithPermissions } from "@/components/roles/with-permissions";
import {
  SettingsBlock,
  SettingsSaveBar,
  SettingsSectionStack,
} from "@/components/settings/settings-block";
import { CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getFrontendDocsUrl } from "@/lib/docs/docs";
import { useModelsWithApiKeys } from "@/lib/llm-models.query";
import {
  useOrganization,
  useUpdateLlmSettings,
} from "@/lib/organization.query";
import { useTeams } from "@/lib/teams/team.query";

type LimitCleanupInterval = NonNullable<
  NonNullable<
    archestraApiTypes.UpdateLlmSettingsData["body"]
  >["limitCleanupInterval"]
>;

const CLEANUP_INTERVAL_LABELS: Record<LimitCleanupInterval, string> = {
  "1h": "Every hour",
  "12h": "Every 12 hours",
  "24h": "Every 24 hours",
  "1w": "Every week",
  "1m": "Every month",
};

type CompressionScope = NonNullable<
  NonNullable<
    archestraApiTypes.UpdateLlmSettingsData["body"]
  >["compressionScope"]
>;
type CompressionMode = "disabled" | CompressionScope;
type DefaultUserLimitMode = "disabled" | "enabled";
type OrganizationLlmSettings = NonNullable<
  ReturnType<typeof useOrganization>["data"]
> & {
  defaultUserLimitValue?: number | null;
  defaultUserLimitModel?: string[] | null;
  defaultUserLimitCleanupInterval?: LimitCleanupInterval | null;
};

const COMPRESSION_MODE_LABELS: Record<CompressionMode, string> = {
  disabled: "Disabled",
  organization: "Organization level",
  team: "Team level",
};

export default function LlmSettingsPage() {
  const { data: organization, isPending: isOrganizationPending } =
    useOrganization();
  const organizationSettings = organization as
    | OrganizationLlmSettings
    | undefined;
  const { data: teams, isPending: areTeamsPending } = useTeams();
  const { data: modelsWithApiKeys = [] } = useModelsWithApiKeys();
  const queryClient = useQueryClient();

  const [compressionMode, setCompressionMode] =
    useState<CompressionMode>("disabled");
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [cleanupInterval, setCleanupInterval] =
    useState<LimitCleanupInterval>("1h");
  const [defaultUserLimitMode, setDefaultUserLimitMode] =
    useState<DefaultUserLimitMode>("disabled");
  const [defaultUserLimitValue, setDefaultUserLimitValue] = useState("");
  const [defaultUserLimitModels, setDefaultUserLimitModels] = useState<
    string[]
  >([]);
  const [isDefaultUserLimitAllModels, setIsDefaultUserLimitAllModels] =
    useState(true);
  const [defaultUserLimitCleanupInterval, setDefaultUserLimitCleanupInterval] =
    useState<LimitCleanupInterval>("1h");
  const toonDocsUrl = getFrontendDocsUrl(
    "platform-costs-and-limits",
    "toon-compression",
  );

  const updateLlmSettingsMutation = useUpdateLlmSettings(
    "LLM settings updated",
    "Failed to update LLM settings",
  );

  // Sync state when both organization and teams data are loaded
  useEffect(() => {
    if (!organizationSettings || !teams) return;
    if (organizationSettings.compressionScope === "organization") {
      setCompressionMode(
        organizationSettings.convertToolResultsToToon
          ? "organization"
          : "disabled",
      );
    } else {
      // Fall back to "disabled" if scope is "team" but no teams exist
      setCompressionMode(teams.length > 0 ? "team" : "disabled");
    }
    setCleanupInterval(
      (organizationSettings.limitCleanupInterval as LimitCleanupInterval) ||
        "1h",
    );
    setDefaultUserLimitMode(
      organizationSettings.defaultUserLimitValue ? "enabled" : "disabled",
    );
    setDefaultUserLimitValue(
      organizationSettings.defaultUserLimitValue
        ? String(organizationSettings.defaultUserLimitValue)
        : "",
    );
    const defaultModels = organizationSettings.defaultUserLimitModel ?? [];
    setDefaultUserLimitModels(defaultModels);
    setIsDefaultUserLimitAllModels(defaultModels.length === 0);
    setDefaultUserLimitCleanupInterval(
      (organizationSettings.defaultUserLimitCleanupInterval as LimitCleanupInterval) ||
        (organizationSettings.limitCleanupInterval as LimitCleanupInterval) ||
        "1h",
    );
    const enabledTeams = teams
      .filter((team) => team.convertToolResultsToToon)
      .map((team) => team.id);
    setSelectedTeamIds(enabledTeams);
  }, [organizationSettings, teams]);

  const loadedTeams = teams ?? [];
  const modelOptions = modelsWithApiKeys.map((model) => ({
    value: model.modelId,
    model: model.modelId,
    provider: model.provider,
    pricePerMillionInput: model.pricePerMillionInput ?? "0",
    pricePerMillionOutput: model.pricePerMillionOutput ?? "0",
  }));

  // Determine if anything has changed from server state
  const serverCompressionMode: CompressionMode =
    organizationSettings?.compressionScope === "organization"
      ? organizationSettings?.convertToolResultsToToon
        ? "organization"
        : "disabled"
      : loadedTeams.length > 0
        ? "team"
        : "disabled";

  const serverCleanupInterval =
    (organizationSettings?.limitCleanupInterval as LimitCleanupInterval) ||
    "1h";
  const serverDefaultUserLimitMode: DefaultUserLimitMode =
    organizationSettings?.defaultUserLimitValue ? "enabled" : "disabled";
  const serverDefaultUserLimitValue =
    organizationSettings?.defaultUserLimitValue !== null &&
    organizationSettings?.defaultUserLimitValue !== undefined
      ? String(organizationSettings.defaultUserLimitValue)
      : "";
  const serverDefaultUserLimitModels =
    organizationSettings?.defaultUserLimitModel ?? [];
  const serverIsDefaultUserLimitAllModels =
    serverDefaultUserLimitModels.length === 0;
  const serverDefaultUserLimitCleanupInterval =
    (organizationSettings?.defaultUserLimitCleanupInterval as LimitCleanupInterval) ||
    serverCleanupInterval;

  const serverTeamIds = loadedTeams
    .filter((team) => team.convertToolResultsToToon)
    .map((team) => team.id)
    .sort();

  const hasCompressionChanges =
    compressionMode !== serverCompressionMode ||
    (compressionMode === "team" &&
      JSON.stringify([...selectedTeamIds].sort()) !==
        JSON.stringify(serverTeamIds));

  const hasCleanupChanges = cleanupInterval !== serverCleanupInterval;
  const hasDefaultUserLimitChanges =
    defaultUserLimitMode !== serverDefaultUserLimitMode ||
    defaultUserLimitValue !== serverDefaultUserLimitValue ||
    isDefaultUserLimitAllModels !== serverIsDefaultUserLimitAllModels ||
    (!isDefaultUserLimitAllModels &&
      JSON.stringify([...defaultUserLimitModels].sort()) !==
        JSON.stringify([...serverDefaultUserLimitModels].sort())) ||
    defaultUserLimitCleanupInterval !== serverDefaultUserLimitCleanupInterval;

  const isInitialLoading = isOrganizationPending || areTeamsPending;
  const hasChanges =
    !isInitialLoading &&
    (hasCompressionChanges || hasCleanupChanges || hasDefaultUserLimitChanges);
  const isDefaultUserLimitInvalid =
    defaultUserLimitMode === "enabled" &&
    (Number(defaultUserLimitValue) <= 0 ||
      (!isDefaultUserLimitAllModels && defaultUserLimitModels.length === 0));

  const handleSave = async () => {
    const mutations: Promise<unknown>[] = [];

    // Collect compression settings mutation
    if (hasCompressionChanges) {
      if (compressionMode === "disabled") {
        mutations.push(
          updateLlmSettingsMutation.mutateAsync({
            compressionScope: "organization",
            convertToolResultsToToon: false,
          }),
        );
      } else if (compressionMode === "organization") {
        mutations.push(
          updateLlmSettingsMutation.mutateAsync({
            compressionScope: "organization",
            convertToolResultsToToon: true,
          }),
        );
      } else {
        mutations.push(
          updateLlmSettingsMutation
            .mutateAsync({
              compressionScope: "team",
              convertToolResultsToToon: false,
            })
            .then(() =>
              Promise.all(
                loadedTeams.map((team) =>
                  archestraApiSdk.updateTeam({
                    path: { id: team.id },
                    body: {
                      name: team.name,
                      description: team.description ?? undefined,
                      convertToolResultsToToon: selectedTeamIds.includes(
                        team.id,
                      ),
                    },
                  }),
                ),
              ),
            )
            .then(() => queryClient.invalidateQueries({ queryKey: ["teams"] })),
        );
      }
    }

    // Collect cleanup interval mutation
    if (hasCleanupChanges) {
      mutations.push(
        updateLlmSettingsMutation.mutateAsync({
          limitCleanupInterval: cleanupInterval,
        }),
      );
    }

    if (hasDefaultUserLimitChanges) {
      mutations.push(
        updateLlmSettingsMutation.mutateAsync({
          defaultUserLimitValue:
            defaultUserLimitMode === "enabled"
              ? Number(defaultUserLimitValue)
              : null,
          defaultUserLimitModel:
            defaultUserLimitMode === "enabled" && !isDefaultUserLimitAllModels
              ? defaultUserLimitModels
              : null,
          defaultUserLimitCleanupInterval:
            defaultUserLimitMode === "enabled"
              ? defaultUserLimitCleanupInterval
              : undefined,
        }),
      );
    }

    const results = await Promise.allSettled(mutations);
    const failures = results.filter((r) => r.status === "rejected");
    if (failures.length > 0 && failures.length < results.length) {
      toast.error("Some settings failed to save. Please try again.");
    } else if (failures.length === results.length && failures.length > 0) {
      toast.error("Failed to save settings.");
    }
  };

  const handleCancel = () => {
    setCompressionMode(serverCompressionMode);
    setCleanupInterval(serverCleanupInterval);
    setDefaultUserLimitMode(serverDefaultUserLimitMode);
    setDefaultUserLimitValue(serverDefaultUserLimitValue);
    setDefaultUserLimitModels(serverDefaultUserLimitModels);
    setIsDefaultUserLimitAllModels(serverIsDefaultUserLimitAllModels);
    setDefaultUserLimitCleanupInterval(serverDefaultUserLimitCleanupInterval);
    setSelectedTeamIds(
      loadedTeams
        .filter((team) => team.convertToolResultsToToon)
        .map((team) => team.id),
    );
  };

  return (
    <SettingsSectionStack>
      <SettingsBlock
        title="Apply compression to tool results"
        description={
          <>
            Reduce LLM token usage up to 60% by using TOON (Token-Oriented
            Object Notation) compression for tool results.
            {toonDocsUrl && (
              <>
                {" "}
                <ExternalDocsLink
                  href={toonDocsUrl}
                  className="text-inherit underline underline-offset-4"
                  showIcon={false}
                >
                  Learn how TOON compression works
                </ExternalDocsLink>
                .
              </>
            )}
          </>
        }
        control={
          <WithPermissions
            permissions={{ llmSettings: ["update"] }}
            noPermissionHandle="tooltip"
          >
            {({ hasPermission }) => (
              <Select
                value={compressionMode}
                onValueChange={(value: CompressionMode) =>
                  setCompressionMode(value)
                }
                disabled={updateLlmSettingsMutation.isPending || !hasPermission}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(COMPRESSION_MODE_LABELS).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            )}
          </WithPermissions>
        }
      >
        {compressionMode === "team" && (
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Select teams</CardTitle>
            {loadedTeams.length === 0 ? (
              <p className="text-sm text-muted-foreground w-48">
                No teams available
              </p>
            ) : (
              <div className="w-48">
                <MultiSelect
                  value={selectedTeamIds}
                  onValueChange={setSelectedTeamIds}
                  placeholder="Select teams..."
                  items={loadedTeams.map((team) => ({
                    value: team.id,
                    label: team.name,
                  }))}
                  disabled={updateLlmSettingsMutation.isPending}
                />
              </div>
            )}
          </div>
        )}
      </SettingsBlock>
      <SettingsBlock
        title="Default cleanup interval for new limits"
        description="Preselected reset schedule when admins define a new usage limit."
        control={
          <WithPermissions
            permissions={{ llmSettings: ["update"] }}
            noPermissionHandle="tooltip"
          >
            {({ hasPermission }) => (
              <Select
                value={cleanupInterval}
                onValueChange={(value: LimitCleanupInterval) =>
                  setCleanupInterval(value)
                }
                disabled={updateLlmSettingsMutation.isPending || !hasPermission}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CLEANUP_INTERVAL_LABELS).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            )}
          </WithPermissions>
        }
      />
      <SettingsBlock
        title="Default user limit"
        description="Apply one token-cost limit template to every current and future user."
        control={
          <WithPermissions
            permissions={{ llmSettings: ["update"] }}
            noPermissionHandle="tooltip"
          >
            {({ hasPermission }) => (
              <Select
                value={defaultUserLimitMode}
                onValueChange={(value: DefaultUserLimitMode) =>
                  setDefaultUserLimitMode(value)
                }
                disabled={updateLlmSettingsMutation.isPending || !hasPermission}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="disabled">Disabled</SelectItem>
                  <SelectItem value="enabled">Enabled</SelectItem>
                </SelectContent>
              </Select>
            )}
          </WithPermissions>
        }
      >
        {defaultUserLimitMode === "enabled" && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Limit value ($)</Label>
                <Input
                  value={
                    defaultUserLimitValue
                      ? Number(defaultUserLimitValue).toLocaleString("en-US")
                      : ""
                  }
                  onChange={(event) =>
                    setDefaultUserLimitValue(
                      event.target.value.replace(/[^0-9]/g, ""),
                    )
                  }
                  placeholder="100"
                  inputMode="numeric"
                  disabled={updateLlmSettingsMutation.isPending}
                />
              </div>
              <div className="space-y-2">
                <Label>Cleanup interval</Label>
                <Select
                  value={defaultUserLimitCleanupInterval}
                  onValueChange={(value: LimitCleanupInterval) =>
                    setDefaultUserLimitCleanupInterval(value)
                  }
                  disabled={updateLlmSettingsMutation.isPending}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(CLEANUP_INTERVAL_LABELS).map(
                      ([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Models</Label>
              <LlmModelPicker
                multiple
                sortDirection="desc"
                value={
                  isDefaultUserLimitAllModels ? ["all"] : defaultUserLimitModels
                }
                onValueChange={(values) => {
                  const isAllModels = values.includes("all");
                  setIsDefaultUserLimitAllModels(isAllModels);
                  setDefaultUserLimitModels(isAllModels ? [] : values);
                }}
                models={modelOptions}
                editable
                includeAllOption
              />
            </div>
          </div>
        )}
      </SettingsBlock>
      <SettingsSaveBar
        hasChanges={hasChanges}
        isSaving={updateLlmSettingsMutation.isPending}
        permissions={{ llmSettings: ["update"] }}
        onSave={handleSave}
        onCancel={handleCancel}
        disabledSave={isDefaultUserLimitInvalid}
      />
    </SettingsSectionStack>
  );
}
