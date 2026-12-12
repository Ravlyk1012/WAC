// =====================================================
// WAC Prototype 2.0
// D3.js Interactive Classification Atlas
// =====================================================


// =====================================================
// 1. 基本設定
// =====================================================

// ノード・枝線の基本色

const WAC_COLOR = "#465565";


// ノードの大きさ

const NODE_RADIUS = {
    center: 15,
    portal: 10,
    normal: 7
};


// ノード間の基本距離

const NODE_SPACING = 115;


// 現在中心に表示しているノード

let currentCenter = null;


// D3.jsの描画要素

let svg;
let viewport;
let zoomBehavior;


// 現在表示しているノード

let visibleNodes = [];

// ==============================
// アニメーション管理
// ==============================

// 現在実行中のアニメーションID

let animationFrameId = null;


// アニメーション開始時刻

const animationStart = performance.now();


// =====================================================
// 画面遷移アニメーションの設定
// =====================================================

// 中心ノードへの移動時間（ミリ秒）
const TRANSITION_MOVE = 700;

// 新しいツリーの出現時間
const TRANSITION_FADE = 500;

// 画面遷移中かどうか
let isTransitioning = false;


// =====================================================
// 旗画像の表示サイズを取得
// =====================================================

// 画像本来の縦横比を維持しながら、
// 表示高さを14pxに統一する。
//
// 読み込みに失敗した場合は、
// 従来の20×14pxを使用する。

function loadFlagSize(src) {

    return new Promise(resolve => {

        const img = new Image();

        img.onload = () => {

            const ratio =
                img.naturalWidth / img.naturalHeight;

            if (!Number.isFinite(ratio) || ratio <= 0) {

                resolve({ width: 20, height: 14 });
                return;

            }

            resolve({
                width: 14 * ratio,
                height: 14
            });

        };

        img.onerror = () => {

            resolve({
                width: 20,
                height: 14
            });

        };

        img.src = src;

    });

}


// =====================================================
// 2. JSONの読み込み
// =====================================================

window.addEventListener("DOMContentLoaded", async () => {

    try {

        // 読み込み対象ファイル一覧を取得

        const response = await fetch("data/language.json");

        if (!response.ok) {
            throw new Error("language.json の取得に失敗");
        }

        const listData = await response.json();


        // 全ノードJSONを並列読み込み

        const dataList = await Promise.all(

            listData.languages.map(async file => {

                const res = await fetch(`data/${file}`);

                if (!res.ok) {
                    throw new Error(`${file} の取得に失敗`);
                }

                return await res.json();

            })

        );


        // 既存の nodes / nodeMap に登録

        dataList.forEach(node => {

            nodes.push(node);

            nodeMap[node.node_key] = node;

        });

        // =====================================================
        // 旗画像のサイズを事前に取得
        // =====================================================

        // 旗画像を持つノードだけを対象にする。
        // すべての取得が完了してから描画を開始する。

        await Promise.all(

            nodes.map(async node => {

                if (!node.flag_image) {
                    return;
                }

                const size =
                    await loadFlagSize(node.flag_image);

                // 描画時に利用するサイズを保存

                node.flag_width = size.width;
                node.flag_height = size.height;

            })

        );


        // ルートノードを取得

        const root = nodes.find(node => !node.parent);

        if (!root) {
            throw new Error("ルートノードがありません");
        }


        // D3.js描画領域を準備

        initializeD3();


        // ==============================
        // 初期表示はアニメーションなしで配置
        // ==============================

        // オープニング演出はintro.jsが担当する。
        // D3.js側では最初から正しい位置に配置する。

        showTree(root, true);

        // ==============================
        // 初期履歴の登録・復元
        // ==============================

        const savedState = history.state;

        if (savedState?.wac && nodeMap[savedState.center]) {

            const savedCenter = nodeMap[savedState.center];

            if (savedCenter.node_key !== root.node_key) {
                showTree(savedCenter, true);
            }

            if (savedState.card && nodeMap[savedState.card]) {
                showCard(nodeMap[savedState.card], true);
            }

        } else {

            // 初期画面は新しい履歴を増やさず登録
            saveHistory(root, null, true);

        }


        // ボタンの設定

        initializeNavigation();

    }

    catch (error) {

        console.error("WAC初期化エラー:", error);

    }

});


// =====================================================
// 3. D3.js描画領域の初期化
// =====================================================

function initializeD3() {

    const container = d3.select("#tree");


    // SVG描画領域を作成

    svg = container
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%");


    // ツリー全体を格納するグループ
    // パン・ズーム操作では、このグループ全体を動かす

    viewport = svg.append("g");


    // パン・ズーム操作を設定

    zoomBehavior = d3.zoom()

        .scaleExtent([0.35, 3])

        .on("zoom", event => {

            viewport.attr(
                "transform",
                event.transform
            );

        });


    svg.call(zoomBehavior);

}


// =====================================================
// 4. 表示対象ノードの取得
// =====================================================

// 中心ノードから子孫をたどる。
// 次の view_center に到達したら、
// そのノードを表示して探索を停止する。

function getVisibleTree(centerNode) {

    function buildBranch(node, isRoot = false) {

        const result = {
            ...node,
            children: []
        };


        // 中心ではない view_center ノードは
        // ここから先を展開しない

        if (!isRoot && node.view_center === true) {

            return result;

        }


        // 直接の子ノードを取得

        const children = nodes

            .filter(n => n.parent === node.node_key)

            .sort((a, b) =>

                (a.display_order ?? 9999)
                -
                (b.display_order ?? 9999)

            );


        // 子孫を再帰的に取得

        result.children = children.map(child =>

            buildBranch(child)

        );


        return result;

    }


    return buildBranch(centerNode, true);

}


// =====================================================
// 系統樹の表示
// =====================================================

function showTree(centerNode, instant = false) {

    currentCenter = centerNode;

    // ==============================
    // 既存の描画を削除
    // ==============================

    if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }

    viewport.selectAll("*").remove();

    // ==============================
    // 表示対象の分類体系を取得
    // ==============================

    const treeData = getVisibleTree(centerNode);

    const root = d3.hierarchy(treeData);

    // ==============================
    // 放射状ツリーの基本配置
    // ==============================

    const radius = Math.max(
        240,
        root.height * NODE_SPACING
    );

    const layout = d3.tree()
        .size([2 * Math.PI, radius])
        .separation((a, b) =>
            a.parent === b.parent ? 1 : 1.5
        );

    layout(root);

    visibleNodes = root.descendants();

    visibleNodes.forEach((node, index) => {
        node.index = index;
    });

    // ==============================
    // ノードと枝線を描画
    // ==============================

    drawLinks(root);
    drawNodes(root);

    // ==============================
    // ノード同士の衝突回避
    // ==============================

    optimizeNodePositions(root);


    // ==============================
    // ラベル位置の自動最適化
    // ==============================

    optimizeLabelPositions(root);


    // ==============================
    // ふわふわアニメーション開始
    // ==============================

    startFloatingAnimation();

    // ==============================
        // 表示位置の調整
        // ==============================

        // 画面遷移中は即座に位置を確定。
        // 通常時は従来のアニメーションを使用。

        recenterView(instant);

        updateBackButton();

}

// =====================================================
// ノード座標の取得
// =====================================================

// 最適化済みの座標があれば、それを優先する。
// なければD3.jsの放射状配置を利用する。

function getPosition(node) {

    if (
        Number.isFinite(node.layoutX) &&
        Number.isFinite(node.layoutY)
    ) {

        return {
            x: node.layoutX,
            y: node.layoutY
        };

    }

    const angle = node.x - Math.PI / 2;

    return {
        x: Math.cos(angle) * node.y,
        y: Math.sin(angle) * node.y
    };

}

// =====================================================
// ノード配置の最適化
// =====================================================

// 円・画像・ラベルを含む表示領域を測定し、
// 重なりを減らすようにノードの位置を調整する。
//
// 分類体系の放射状配置を初期位置として利用し、
// 必要なノードだけを押し離す。

function optimizeNodePositions(root) {

    const descendants = root.descendants();

    const nodeElements = viewport
        .selectAll("g.node")
        .nodes();

    const padding = 12;

    // ==============================
    // 初期位置と表示領域を取得
    // ==============================

    descendants.forEach((d, index) => {

        const position = getPosition(d);

        d.layoutX = position.x;
        d.layoutY = position.y;

        d.anchorX = position.x;
        d.anchorY = position.y;

        // SVGの円・画像・文字を含む範囲
        const box = nodeElements[index].getBBox();

        d.box = {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height
        };

    });

    // ==============================
    // ノード同士の衝突を解消
    // ==============================

    const iterations = 180;

    for (let step = 0; step < iterations; step++) {

        let collisions = 0;

        for (let i = 0; i < descendants.length; i++) {

            const a = descendants[i];

            for (let j = i + 1; j < descendants.length; j++) {

                const b = descendants[j];

                // それぞれの表示領域の中心

                const ax =
                    a.layoutX + a.box.x + a.box.width / 2;

                const ay =
                    a.layoutY + a.box.y + a.box.height / 2;

                const bx =
                    b.layoutX + b.box.x + b.box.width / 2;

                const by =
                    b.layoutY + b.box.y + b.box.height / 2;

                // 矩形同士の重なり幅

                const overlapX =
                    (a.box.width + b.box.width) / 2
                    + padding
                    - Math.abs(ax - bx);

                const overlapY =
                    (a.box.height + b.box.height) / 2
                    + padding
                    - Math.abs(ay - by);

                if (overlapX <= 0 || overlapY <= 0) {
                    continue;
                }

                collisions++;

                // 中心ノードは固定する
                const aFixed = a.depth === 0;
                const bFixed = b.depth === 0;

                // 重なりの小さい方向へ押し離す

                if (overlapX < overlapY) {

                    const direction = ax <= bx ? 1 : -1;
                    const shift = overlapX * 0.52;

                    if (!aFixed && !bFixed) {
                        a.layoutX -= direction * shift;
                        b.layoutX += direction * shift;
                    } else if (aFixed) {
                        b.layoutX += direction * overlapX;
                    } else {
                        a.layoutX -= direction * overlapX;
                    }

                } else {

                    const direction = ay <= by ? 1 : -1;
                    const shift = overlapY * 0.52;

                    if (!aFixed && !bFixed) {
                        a.layoutY -= direction * shift;
                        b.layoutY += direction * shift;
                    } else if (aFixed) {
                        b.layoutY += direction * overlapY;
                    } else {
                        a.layoutY -= direction * overlapY;
                    }

                }

            }

        }

        // ==============================
        // 元の放射状配置への緩やかな引力
        // ==============================

        // 衝突回避によって枝が散らばりすぎないよう、
        // 初期位置へ少しだけ引き戻す。

        descendants.forEach(d => {

            if (d.depth === 0) return;

            d.layoutX +=
                (d.anchorX - d.layoutX) * 0.008;

            d.layoutY +=
                (d.anchorY - d.layoutY) * 0.008;

        });

        // 重なりが解消されたら終了

        if (collisions === 0) {
            break;
        }

    }

    // ==============================
    // 最終位置を反映
    // ==============================

    descendants.forEach((d, index) => {

        d.fx = d.layoutX;
        d.fy = d.layoutY;

        d3.select(nodeElements[index])
            .attr(
                "transform",
                `translate(${d.fx},${d.fy})`
            );

    });

    // 枝線も最終位置へ合わせる

    viewport.selectAll(".tree-link")
        .attr("x1", d => d.source.fx)
        .attr("y1", d => d.source.fy)
        .attr("x2", d => d.target.fx)
        .attr("y2", d => d.target.fy);

}

// =====================================================
// ラベルの自動配置
// =====================================================

// 8方向の候補から、ほかのラベル・ノード・枝線と
// 最も干渉しにくい位置を選択する。

function optimizeLabelPositions(root) {

    const descendants = root.descendants();

    const groups = viewport
        .selectAll("g.node")
        .nodes();

    const links = root.links();

    const placedLabels = [];

    const margin = 8;

    // ==============================
    // 矩形同士の重なり面積
    // ==============================

    function overlapArea(a, b) {

        const width = Math.max(
            0,
            Math.min(a.x + a.width, b.x + b.width)
            - Math.max(a.x, b.x)
        );

        const height = Math.max(
            0,
            Math.min(a.y + a.height, b.y + b.height)
            - Math.max(a.y, b.y)
        );

        return width * height;

    }

    // ==============================
    // 枝線とラベルの干渉判定
    // ==============================

    // 線分上の点を調べて、
    // ラベル領域を通過しているか判定する。
    // 初期版として簡易的なサンプリングを使用。

    function lineOverlap(rect, link) {

        const x1 = link.source.layoutX;
        const y1 = link.source.layoutY;

        const x2 = link.target.layoutX;
        const y2 = link.target.layoutY;

        const length = Math.hypot(
            x2 - x1,
            y2 - y1
        );

        const steps = Math.max(
            12,
            Math.ceil(length / 5)
        );

        let hits = 0;

        for (let i = 0; i <= steps; i++) {

            const t = i / steps;

            const x = x1 + (x2 - x1) * t;
            const y = y1 + (y2 - y1) * t;

            if (
                x >= rect.x - 3 &&
                x <= rect.x + rect.width + 3 &&
                y >= rect.y - 3 &&
                y <= rect.y + rect.height + 3
            ) {
                hits++;
            }

        }

        return hits;

    }

    // ==============================
    // ノードごとにラベル位置を決定
    // ==============================

    descendants.forEach((d, index) => {

        const group = d3.select(groups[index]);

        const label = group.select(".node-label");

        // ラベルの実際の大きさを取得

        const box = label.node().getBBox();

        const width = box.width;
        const height = box.height;

        const radius = getNodeRadius(d);

        const distance = radius + margin;

        // ==============================
        // 8方向の候補位置
        // ==============================

        const candidates = [

            { x: distance, y: -height / 2 },
            { x: -distance - width, y: -height / 2 },

            { x: -width / 2, y: -distance - height },
            { x: -width / 2, y: distance },

            { x: distance, y: -distance - height },
            { x: distance, y: distance },

            { x: -distance - width, y: -distance - height },
            { x: -distance - width, y: distance }

        ];

        let best = null;
        let bestScore = Infinity;

        // ==============================
        // 候補位置を評価
        // ==============================

        candidates.forEach((candidate, candidateIndex) => {

            const rect = {

                x: d.layoutX + candidate.x + box.x,
                y: d.layoutY + candidate.y + box.y,

                width,
                height

            };

            let score = 0;

            // 他のラベルとの重なり

            placedLabels.forEach(other => {

                score += overlapArea(rect, other) * 20;

            });

            // 他のノードの円との重なり

            descendants.forEach(other => {

                const r = getNodeRadius(other) + 4;

                const circleBox = {

                    x: other.layoutX - r,
                    y: other.layoutY - r,

                    width: r * 2,
                    height: r * 2

                };

                score += overlapArea(rect, circleBox) * 30;

            });

            // 枝線との干渉

            links.forEach(link => {

                score += lineOverlap(rect, link) * 12;

            });

            // 同点なら右側を少し優先

            score += candidateIndex * 0.01;

            if (score < bestScore) {

                bestScore = score;
                best = {
                    candidate,
                    rect
                };

            }

        });

        // ==============================
        // 最適位置を反映
        // ==============================

        label.attr(
            "transform",
            `translate(${best.candidate.x},${best.candidate.y})`
        );

        placedLabels.push(best.rect);

    });

}


// =====================================================
// 7. 枝線の描画
// =====================================================

function drawLinks(root) {

    const linkGroup = viewport
        .append("g")
        .attr("class", "links");


    linkGroup
        .selectAll("line")
        .data(root.links())
        .join("line")

        .attr("class", "tree-link")

        .attr("stroke", WAC_COLOR)

        .attr("stroke-width", 1.2)

        .attr("stroke-opacity", 0.6);

}


// =====================================================
// 8. ノードの描画
// =====================================================

function drawNodes(root) {

    const nodeGroup = viewport
        .append("g")
        .attr("class", "nodes");


    // 各ノードのグループを作成

    const groups = nodeGroup

        .selectAll("g.node")

        .data(root.descendants())

        .join("g")

        .attr("class", "node")

        .style("cursor", "pointer");


    // ノードの種類を判定

    groups.each(function(d) {

        d.isCenter = d.depth === 0;

        d.isPortal =
            !d.isCenter &&
            d.data.view_center === true;

        d.hovered = false;

    });


    // 円の描画

    groups.append("circle")

        .attr("class", "node-circle")

        .attr("r", d => {

            if (d.isCenter) {
                return NODE_RADIUS.center;
            }

            if (d.isPortal) {
                return NODE_RADIUS.portal;
            }

            return NODE_RADIUS.normal;

        })

        .attr("fill", d =>

            d.isPortal ? "white" : WAC_COLOR

        )

        .attr("stroke", WAC_COLOR)

        .attr("stroke-width", 2);


    // ラベルの描画

    groups.each(function(d) {

        const group = d3.select(this);

        drawNodeLabel(group, d.data);

    });


    // マウスオーバー

    groups.on("mouseenter", function(event, d) {

        d.hovered = true;

        d3.select(this)
            .select("circle")
            .transition()
            .duration(180)
            .attr(
                "r",
                getNodeRadius(d) * 1.15
            );

    });


    // マウスアウト

    groups.on("mouseleave", function(event, d) {

        d.hovered = false;

        d3.select(this)
            .select("circle")
            .transition()
            .duration(180)
            .attr(
                "r",
                getNodeRadius(d)
            );

    });


    // クリック操作

    groups.on("click", function(event, d) {

        event.stopPropagation();

        handleNodeClick(d);

    });



}


// =====================================================
// 9. ノードの大きさ
// =====================================================

function getNodeRadius(d) {

    if (d.isCenter) {
        return NODE_RADIUS.center;
    }

    if (d.isPortal) {
        return NODE_RADIUS.portal;
    }

    return NODE_RADIUS.normal;

}


// =====================================================
// ノードラベルの生成
// =====================================================

// 画像があれば画像＋文字、なければ文字のみ。
// 画像は本来の縦横比を維持する。
// 枠線は画像の表示サイズに合わせる。
//
// ラベルの配置位置は、後続の
// optimizeLabelPositions() が決定する。

function drawNodeLabel(group, node) {

    // ==============================
    // ラベル全体のグループ
    // ==============================

    const label = group
        .append("g")
        .attr("class", "node-label");

    let textOffset = 0;

    // ==============================
    // 旗画像が存在する場合
    // ==============================

    if (node.flag_image) {

        const width =
            node.flag_width ?? 20;

        const height =
            node.flag_height ?? 14;

        // 画像を文字の中央付近に配置

        const imageY = -height / 2;

        // ==============================
        // 旗画像
        // ==============================

        label.append("image")

            .attr("href", node.flag_image)

            .attr("x", 0)
            .attr("y", imageY)

            .attr("width", width)
            .attr("height", height)

            .attr("preserveAspectRatio", "xMidYMid meet");

        // ==============================
        // 旗画像の枠線
        // ==============================

        // 画像と同じ大きさの矩形を重ねる。
        // 白い部分が背景に溶け込むのを防ぐ。

        label.append("rect")

            .attr("class", "flag-border")

            .attr("x", 0)
            .attr("y", imageY)

            .attr("width", width)
            .attr("height", height)

            .attr("fill", "none")

            .attr("stroke", "#777")

            .attr("stroke-width", 0.7)

            .attr("pointer-events", "none");

        // 画像と文字の間隔

        textOffset = width + 5;

    }

    // ==============================
    // ノード名
    // ==============================

    label.append("text")

        .attr("x", textOffset)

        .attr("y", 5)

        .attr("font-size", 14)

        .attr("fill", WAC_COLOR)

        .text(node.name);

}



// =====================================================
// ノードクリック処理
// =====================================================

function handleNodeClick(d) {

    // 画面遷移中は操作を受け付けない
    if (isTransitioning) return;

    const node = nodeMap[d.data.node_key];

    // ==============================
    // 現在の中心ノード
    // ==============================

    if (d.isCenter) {

        showCard(node);
        return;

    }

    // ==============================
    // 中心へ移動可能なノード
    // ==============================

    if (d.isPortal) {

        transitionToCenter(node, d);
        return;

    }

    // ==============================
    // 通常ノード
    // ==============================

    showCard(node);

}

// =====================================================
// 中心ノード切り替えアニメーション
// =====================================================

// 選択されたノードを画面中央へ移動させる。
// 移動完了後、新しい分類ツリーを描画する。

async function transitionToCenter(node, d) {

    // ==============================
    // 連続操作を防止
    // ==============================

    if (isTransitioning) return;

    isTransitioning = true;

    try {

        // ==============================
        // 浮遊アニメーションを一時停止
        // ==============================

        if (animationFrameId !== null) {

            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;

        }

        // ==============================
        // 描画領域のサイズを取得
        // ==============================

        const container =
            document.getElementById("tree");

        const width = container.clientWidth;
        const height = container.clientHeight;

        // 選択ノードの現在位置
        const x = d.fx;
        const y = d.fy;

        // 現在のズーム倍率を維持
        const currentTransform =
            d3.zoomTransform(svg.node());

        const scale = currentTransform.k;

        // ==============================
        // 選択ノードが画面中央に来る位置を計算
        // ==============================

        const targetTransform = d3.zoomIdentity

            .translate(
                width / 2 - x * scale,
                height / 2 - y * scale
            )

            .scale(scale);

        // ==============================
        // ツリー全体を移動
        // ==============================

        // 選択ノードを中央に移動させながら、
        // 既存のツリーを徐々に薄くする。

        await Promise.all([

            svg.transition()
                .duration(TRANSITION_MOVE)
                .ease(d3.easeCubicInOut)
                .call(
                    zoomBehavior.transform,
                    targetTransform
                )
                .end(),

            viewport.transition()
                .duration(TRANSITION_MOVE)
                .ease(d3.easeCubicInOut)
                .style("opacity", 0.15)
                .end()

        ]);

        // ==============================
        // 新しいツリーを生成
        // ==============================

        showTree(node, true);

        // 新しい中心ノードを履歴に記録
        saveHistory(node);

        // 新しいツリーは透明状態から開始
        viewport.style("opacity", 0);

        // ==============================
        // 新しいツリーをフェードイン
        // ==============================

        await viewport.transition()
            .duration(TRANSITION_FADE)
            .ease(d3.easeCubicOut)
            .style("opacity", 1)
            .end();

    }

    catch (error) {

        console.error(
            "中心切り替えアニメーションエラー:",
            error
        );

        // 中断時も操作不能にならないよう復旧
        viewport.style("opacity", 1);

    }

    finally {

        isTransitioning = false;

    }

}

// =====================================================
// 上位中心ノードへ戻るアニメーション
// =====================================================

// 現在のツリーをフェードアウトさせ、
// 上位中心ノードのツリーを表示する。

async function transitionToParentCenter() {

    // ==============================
    // 連続操作を防止
    // ==============================

    if (isTransitioning) return;

    const parent = getParentCenter(currentCenter);

    if (!parent) return;

    isTransitioning = true;

    try {

        // ==============================
        // 浮遊アニメーションを停止
        // ==============================

        if (animationFrameId !== null) {

            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;

        }

        // ==============================
        // 現在のツリーをフェードアウト
        // ==============================

        await viewport.transition()
            .duration(TRANSITION_FADE)
            .ease(d3.easeCubicInOut)
            .style("opacity", 0)
            .end();

        // ==============================
        // 上位ツリーを描画
        // ==============================

        showTree(parent, true);

        // 上位画面への移動も履歴に記録
        saveHistory(parent);

        // 新しいツリーは透明状態から開始

        viewport.style("opacity", 0);

        // ==============================
        // 上位ツリーをフェードイン
        // ==============================

        await viewport.transition()
            .duration(TRANSITION_FADE)
            .ease(d3.easeCubicOut)
            .style("opacity", 1)
            .end();

    }

    catch (error) {

        console.error(
            "上位画面への遷移エラー:",
            error
        );

        viewport.style("opacity", 1);

    }

    finally {

        isTransitioning = false;

    }

}


// =====================================================
// 12. ふわふわアニメーション（滑らか版）
// =====================================================

// ノードは基本位置の周囲をゆっくり漂う。
// 現在位置から目標位置へ滑らかに近づける。
// ホバー中は停止し、解除後は自然に動き始める。

function startFloatingAnimation() {

    // ==============================
    // 前のアニメーションを停止
    // ==============================

    if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }

    // ノード要素を一度だけ取得する

    const groups = viewport.selectAll("g.node");

    const nodeElements = groups.nodes();

    const linkElements = viewport
        .selectAll(".tree-link")
        .nodes();

    // ==============================
    // 初期座標と位相を設定
    // ==============================

    groups.each(function(d, index) {

        const base = getPosition(d);

        d.baseX = base.x;
        d.baseY = base.y;

        d.fx = base.x;
        d.fy = base.y;

        // ノードごとに動きのタイミングをずらす
        d.phase = index * 1.7;

        d.hovered = false;

    });

    // ==============================
    // アニメーションの時間管理
    // ==============================

    let lastTime = null;
    let elapsed = 0;

    function animate(now) {

        if (lastTime === null) {
            lastTime = now;
        }

        // 前フレームからの経過時間（秒）
        // タブ復帰時などの極端な時間差は制限する

        const delta = Math.min(
            (now - lastTime) / 1000,
            0.05
        );

        lastTime = now;
        elapsed += delta;

        // ==============================
        // 滑らかな追従率
        // ==============================

        // 60fps基準で約0.08の追従率
        // フレームレートが違っても動きを揃える

        const smoothing =
            1 - Math.pow(1 - 0.20, delta * 60);

        // ==============================
        // 各ノードの位置を更新
        // ==============================

        groups.each(function(d) {

            if (d.isCenter) {

                d.fx = 0;
                d.fy = 0;

            } else if (!d.hovered) {

                // ==============================
                // 穏やかな浮遊運動
                // ==============================

                // 複数の緩やかな周期を組み合わせて、
                // 単純な円運動に見えにくくする。

                const targetX =
                    d.baseX
                    + Math.sin(elapsed * 0.42 + d.phase) * 7
                    + Math.sin(elapsed * 0.21 + d.phase * 0.7) * 3;

                const targetY =
                    d.baseY
                    + Math.cos(elapsed * 0.36 + d.phase) * 7
                    + Math.sin(elapsed * 0.24 + d.phase * 1.3) * 3;

                // 現在位置から目標位置へ補間

                d.fx +=
                    (targetX - d.fx) * smoothing;

                d.fy +=
                    (targetY - d.fy) * smoothing;

            }

            // 円・画像・ラベルをまとめて移動

            // SVG要素を直接更新

            this.setAttribute(
                "transform",
                `translate(${d.fx},${d.fy})`
            );

        });

        // ==============================
        // 枝線の位置更新
        // ==============================

        linkElements.forEach(line => {

            const d = d3.select(line).datum();

            line.setAttribute("x1", d.source.fx);
            line.setAttribute("y1", d.source.fy);

            line.setAttribute("x2", d.target.fx);
            line.setAttribute("y2", d.target.fy);

        });

        // ==============================
        // 次のフレームへ
        // ==============================

        animationFrameId =
            requestAnimationFrame(animate);

    }

    // 最初のフレームを開始

    animationFrameId =
        requestAnimationFrame(animate);

}



// =====================================================
// 画面サイズに応じた表示調整
// =====================================================

// PCではツリー全体が収まるように縮尺を調整。
// スマホでは読みやすい倍率を維持して中央に配置。

function recenterView(instant = false) {

    const container =
        document.getElementById("tree");

    const width = container.clientWidth;
    const height = container.clientHeight;

    if (!width || !height) return;

    // ==============================
    // ツリー全体の表示範囲を取得
    // ==============================

    const bounds = viewport.node().getBBox();

    if (!bounds.width || !bounds.height) return;

    const padding = 35;

    const availableWidth =
        Math.max(1, width - padding * 2);

    const availableHeight =
        Math.max(1, height - padding * 2);

    // ==============================
    // PC・スマホの判定
    // ==============================

    const isMobile =
        window.matchMedia("(max-width: 600px)").matches;

    let scale;

    if (isMobile) {

        // スマホでは小さくしすぎない
        scale = 1;

    } else {

        // PCでは全体が収まる倍率を計算
        scale = Math.min(
            availableWidth / bounds.width,
            availableHeight / bounds.height,
            1.5
        );

        // D3.jsのズーム範囲に収める
        scale = Math.max(0.35, scale);

    }

    // ==============================
    // 表示中心の決定
    // ==============================

    // スマホでは中心ノードを画面中央へ
    // PCではツリー全体の外接範囲を中央へ

    const centerX = isMobile
        ? 0
        : bounds.x + bounds.width / 2;

    const centerY = isMobile
        ? 0
        : bounds.y + bounds.height / 2;

    const transform = d3.zoomIdentity
        .translate(
            width / 2 - centerX * scale,
            height / 2 - centerY * scale
        )
        .scale(scale);

    // ==============================
    // 表示位置を適用
    // ==============================

    if (instant) {

        // アニメーションなしで即座に配置
        svg.call(
            zoomBehavior.transform,
            transform
        );

    } else {

        // 通常時は滑らかに移動
        svg.transition()
            .duration(600)
            .call(
                zoomBehavior.transform,
                transform
            );

    }

}


// =====================================================
// 14. 上位中心ノードを探す
// =====================================================

function getParentCenter(node) {

    let current = nodeMap[node.parent];


    while (current) {

        if (current.view_center === true) {

            return current;

        }


        current = nodeMap[current.parent];

    }


    return null;

}


// =====================================================
// 15. 戻るボタンの更新
// =====================================================

function updateBackButton() {

    const button =
        document.getElementById("back-button");


    const parent = getParentCenter(currentCenter);


    if (!parent) {

        button.hidden = true;

        return;

    }


    button.hidden = false;

    button.textContent =
        `← ${parent.name}に戻る`;

}


// =====================================================
// 16. ナビゲーションボタン
// =====================================================

function initializeNavigation() {

    // ==============================
    // 上位中心ノードへ戻る
    // ==============================

    document
        .getElementById("back-button")
        .addEventListener("click", () => {

            transitionToParentCenter();

        });


    // 現在の中心を画面中央に戻す

    document
        .getElementById("recenter-button")
        .addEventListener("click", () => {

            recenterView();

        });

}

// =====================================================
// 17. ブラウザ履歴管理
// =====================================================

// 現在の中心ノードとカード表示状態を
// ブラウザの履歴に記録する。

function saveHistory(centerNode, cardNode = null, replace = false) {

    const state = {
        wac: true,
        center: centerNode.node_key,
        card: cardNode ? cardNode.node_key : null
    };

    if (replace) {
        history.replaceState(state, "");
    } else {
        history.pushState(state, "");
    }

}


// =====================================================
// 18. ブラウザの戻る・進む操作
// =====================================================

window.addEventListener("popstate", event => {

    const state = event.state;

    if (!state?.wac) {
        return;
    }

    const center = nodeMap[state.center];

    if (!center) {
        return;
    }

    // 実行中の画面遷移を中断
    if (isTransitioning) {
        d3.select("#tree svg").interrupt();
        viewport.interrupt();
        isTransitioning = false;
    }

    // 中心ノードが異なる場合は再描画
    if (currentCenter?.node_key !== center.node_key) {
        showTree(center, true);
    }

    // 履歴にカードがあれば表示
    if (state.card && nodeMap[state.card]) {

        showCard(nodeMap[state.card], true);

    } else {

        closeCard(true);

    }

});