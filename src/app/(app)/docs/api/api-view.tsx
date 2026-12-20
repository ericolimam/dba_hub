"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useMessages, useTranslations } from "next-intl";
import { ChevronRightIcon, FileJsonIcon, LockIcon, SearchIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { RichText } from "../architecture/architecture-view";
import type { OpenApiDocument } from "../types";
import { fieldRows, groupOperations, typeLabel, type FieldRow, type OperationEntry } from "./api-schema";

/** Cor por método, sempre com o nome do método escrito (a cor não é a única pista). */
const METHOD_STYLE: Record<string, string> = {
  get: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  post: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  put: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  patch: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  delete: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
};

function MethodBadge({ method }: { method: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-16 shrink-0 justify-center rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase",
        METHOD_STYLE[method],
      )}
    >
      {method}
    </span>
  );
}

function FieldsTable({ caption, rows }: { caption: string; rows: FieldRow[] }) {
  const t = useTranslations("apiDocs");
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold tracking-wide uppercase">{caption}</h4>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("field")}</TableHead>
              <TableHead>{t("type")}</TableHead>
              <TableHead>{t("required")}</TableHead>
              <TableHead>{t("rules")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.name}>
                <TableCell className="font-mono text-xs">{row.name}</TableCell>
                <TableCell className="font-mono text-xs whitespace-normal">{row.type}</TableCell>
                <TableCell className="text-xs">{row.required ? t("yes") : t("no")}</TableCell>
                <TableCell className="text-xs whitespace-normal">
                  {row.rules.length === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    row.rules.map((rule) => (
                      <span key={rule.key} className="mr-2 inline-block">
                        {t(`rule.${rule.key}`)}: <code className="font-mono">{rule.value}</code>
                      </span>
                    ))
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function Operation({ operation }: { operation: OperationEntry }) {
  const t = useTranslations();
  const isPublic = operation.security.length === 0;
  const permissions = operation["x-permissions"];
  const pathParams = fieldRows({
    properties: Object.fromEntries(operation.parameters.filter((p) => p.in === "path").map((p) => [p.name, p.schema])),
    required: operation.parameters.filter((p) => p.in === "path").map((p) => p.name),
  });
  const query = operation.parameters.filter((p) => p.in === "query");
  const queryRows = fieldRows({
    properties: Object.fromEntries(query.map((p) => [p.name, p.schema])),
    required: query.filter((p) => p.required).map((p) => p.name),
  });
  const bodyRows = fieldRows(operation.requestBody?.content["application/json"].schema);
  const permissionLabel = (permission: string) => {
    const [module, action] = permission.split(".");
    const moduleKey = `modules.${module}`;
    return `${t.has(moduleKey as never) ? t(moduleKey as never) : module} · ${t(`permissions.${action}` as never)}`;
  };

  return (
    <Collapsible className="rounded-lg border">
      <CollapsibleTrigger className="hover:bg-muted/60 focus-visible:ring-ring/50 group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-3">
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform group-data-[panel-open]:rotate-90"
        />
        <MethodBadge method={operation.method} />
        <code className="min-w-0 shrink-0 font-mono text-xs font-medium sm:text-sm">{operation.path}</code>
        <span className="text-muted-foreground hidden min-w-0 flex-1 truncate text-sm md:block">
          {t(`apiDocs.operations.${operation.operationId}` as never)}
        </span>
        {!isPublic && permissions.length > 0 && (
          <LockIcon aria-hidden className="text-muted-foreground ml-auto size-3.5 shrink-0 md:ml-0" />
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4 border-t px-4 py-3">
        <p className="text-sm">{t(`apiDocs.operations.${operation.operationId}` as never)}</p>

        <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{t("apiDocs.access")}</dt>
          <dd className="flex flex-wrap gap-1.5">
            {isPublic ? (
              <Badge variant="outline">{t("apiDocs.public")}</Badge>
            ) : permissions.length === 0 ? (
              <Badge variant="outline">{t("apiDocs.anyUser")}</Badge>
            ) : (
              <>
                {permissions.length > 1 && <span className="text-muted-foreground text-xs">{t("apiDocs.anyOf")}</span>}
                {permissions.map((permission) => (
                  <Badge key={permission} variant="secondary" title={permission}>
                    {permissionLabel(permission)}
                  </Badge>
                ))}
              </>
            )}
            {operation["x-service-token"] && <Badge variant="outline">{t("apiDocs.serviceToken")}</Badge>}
          </dd>
          <dt className="text-muted-foreground">{t("apiDocs.operationId")}</dt>
          <dd>
            <code className="font-mono text-xs">{operation.operationId}</code>
          </dd>
          <dt className="text-muted-foreground">{t("apiDocs.responses")}</dt>
          <dd className="flex flex-wrap gap-1.5">
            {Object.keys(operation.responses).sort().map((code) => (
              <Badge key={code} variant="outline" className="font-mono">
                {code} · {t(`apiDocs.response.${code}` as never)}
              </Badge>
            ))}
          </dd>
        </dl>

        {pathParams.length > 0 && <FieldsTable caption={t("apiDocs.pathParameters")} rows={pathParams} />}
        {queryRows.length > 0 && <FieldsTable caption={t("apiDocs.queryParameters")} rows={queryRows} />}
        {operation.requestBody &&
          (bodyRows.length > 0 ? (
            <FieldsTable caption={t("apiDocs.body")} rows={bodyRows} />
          ) : (
            <p className="text-muted-foreground text-xs">
              {t("apiDocs.body")}: <code className="font-mono">{typeLabel(operation.requestBody.content["application/json"].schema)}</code>
            </p>
          ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function ApiView({ document }: { document: OpenApiDocument }) {
  const t = useTranslations();
  const messages = useMessages() as { errors: Record<string, string> };
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim().toLowerCase());
  const tagLabel = (tag: string) =>
    t.has(`apiDocs.tags.${tag}` as never) ? t(`apiDocs.tags.${tag}` as never) : tag;
  // Recursos pela ordem alfabética do nome traduzido
  const groups = useMemo(
    () => groupOperations(document).sort((a, b) => tagLabel(a.tag).localeCompare(tagLabel(b.tag))),
    // tagLabel depende só de t
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [document, t],
  );

  const filtered = useMemo(() => {
    if (!deferred) return groups;
    return groups
      .map((group) => ({
        ...group,
        operations: group.operations.filter((operation) =>
          [
            operation.method,
            operation.path,
            operation.operationId,
            ...operation["x-permissions"],
            t(`apiDocs.operations.${operation.operationId}` as never),
            tagLabel(group.tag),
          ]
            .join(" ")
            .toLowerCase()
            .includes(deferred),
        ),
      }))
      .filter((group) => group.operations.length > 0);
    // tagLabel depende só de t
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, deferred, t]);
  const total = groups.reduce((sum, group) => sum + group.operations.length, 0);
  const shown = filtered.reduce((sum, group) => sum + group.operations.length, 0);
  const errorCodes = Object.entries(messages.errors).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label={t("apiDocs.resources")} className="lg:sticky lg:top-16 lg:self-start">
        <Card size="sm">
          <CardContent className="space-y-3">
            <Button
              variant="outline"
              className="h-auto w-full py-1.5 whitespace-normal"
              nativeButton={false}
              render={<a href="/api/proxy/docs/openapi" download="dba-hub-openapi.json" />}
            >
              <FileJsonIcon />
              {t("apiDocs.downloadSpec")}
            </Button>
            <div>
              <p className="text-muted-foreground mb-1.5 text-xs font-medium tracking-wide uppercase">
                {t("apiDocs.resources")}
              </p>
              <ul className="max-h-[60vh] space-y-0.5 overflow-y-auto text-sm">
                <li>
                  <a href="#conventions" className="hover:bg-muted focus-visible:ring-ring/50 block rounded px-2 py-1 outline-none focus-visible:ring-3">
                    {t("apiDocs.conventions")}
                  </a>
                </li>
                {groups.map((group) => (
                  <li key={group.tag}>
                    <a
                      href={`#api-${group.tag}`}
                      className="hover:bg-muted focus-visible:ring-ring/50 flex justify-between gap-2 rounded px-2 py-1 outline-none focus-visible:ring-3"
                    >
                      <span className="truncate">{tagLabel(group.tag)}</span>
                      <span className="text-muted-foreground tabular-nums">{group.operations.length}</span>
                    </a>
                  </li>
                ))}
                <li>
                  <a href="#error-codes" className="hover:bg-muted focus-visible:ring-ring/50 block rounded px-2 py-1 outline-none focus-visible:ring-3">
                    {t("apiDocs.errorCodes")}
                  </a>
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </nav>

      <div className="min-w-0 space-y-4">
        <Card>
          <CardContent className="space-y-3">
            <section id="conventions" aria-labelledby="conventions-title" className="scroll-mt-16 space-y-3">
              <h2 id="conventions-title" className="font-heading text-lg font-semibold">
                {t("apiDocs.conventions")}
              </h2>
              <p className="text-sm">
                <RichText text={t("apiDocs.intro", { version: document.info.version, count: total })} />
              </p>
              <ul className="marker:text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
                {[1, 2, 3, 4, 5, 6].map((index) => (
                  <li key={index}>
                    <RichText text={t(`apiDocs.rulesList.${index}` as never)} />
                  </li>
                ))}
              </ul>
            </section>
          </CardContent>
        </Card>

        <div className="relative">
          <SearchIcon aria-hidden className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("apiDocs.search")}
            aria-label={t("apiDocs.search")}
            className="pl-8"
          />
        </div>
        <p className="text-muted-foreground text-xs" aria-live="polite">
          {t("apiDocs.shown", { shown, total })}
        </p>

        {filtered.map((group) => (
          <Card key={group.tag} size="sm">
            <CardContent>
              <section id={`api-${group.tag}`} aria-labelledby={`api-${group.tag}-title`} className="scroll-mt-16 space-y-2">
                <h2 id={`api-${group.tag}-title`} className="font-heading flex items-baseline gap-2 text-base font-semibold">
                  {tagLabel(group.tag)}
                  <code className="text-muted-foreground font-mono text-xs font-normal">/{group.tag}</code>
                </h2>
                {group.operations.map((operation) => (
                  <Operation key={`${operation.method} ${operation.path}`} operation={operation} />
                ))}
              </section>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <p className="text-muted-foreground py-6 text-center text-sm">{t("apiDocs.noResults")}</p>
        )}

        <Card>
          <CardContent>
            <section id="error-codes" aria-labelledby="error-codes-title" className="scroll-mt-16 space-y-3">
              <h2 id="error-codes-title" className="font-heading text-lg font-semibold">
                {t("apiDocs.errorCodes")}
              </h2>
              <p className="text-sm">{t("apiDocs.errorCodesIntro")}</p>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("apiDocs.code")}</TableHead>
                      <TableHead>{t("apiDocs.message")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {errorCodes.map(([code, message]) => (
                      <TableRow key={code}>
                        <TableCell className="font-mono text-xs">{code}</TableCell>
                        <TableCell className="text-sm whitespace-normal">{message}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
