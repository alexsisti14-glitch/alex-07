import { ghl, locationId } from "./client";
import type { GhlOpportunity, Paginated } from "./types";

export async function* listOpportunities(params: {
  pipelineId?: string;
  status?: "open" | "won" | "lost" | "abandoned";
  pageSize?: number;
} = {}): AsyncGenerator<GhlOpportunity[]> {
  const pageSize = params.pageSize ?? 100;
  let page = 1;

  while (true) {
    const res = await ghl.get<Paginated<GhlOpportunity>>("/opportunities/search", {
      location_id: locationId(),
      limit: pageSize,
      page,
      ...(params.pipelineId ? { pipeline_id: params.pipelineId } : {}),
      ...(params.status ? { status: params.status } : {}),
    });

    const batch = res.opportunities ?? res.items ?? [];
    if (batch.length === 0) return;
    yield batch;
    if (batch.length < pageSize) return;
    page += 1;
  }
}

export async function updateOpportunity(
  id: string,
  patch: Partial<Pick<GhlOpportunity, "assignedTo" | "pipelineStageId" | "status" | "monetaryValue" | "name">>,
) {
  return ghl.put(`/opportunities/${id}`, patch);
}

export async function listPipelines() {
  const res = await ghl.get<{ pipelines: Array<{ id: string; name: string; stages: Array<{ id: string; name: string; position: number }> }> }>(
    "/opportunities/pipelines",
    { locationId: locationId() },
  );
  return res.pipelines;
}
