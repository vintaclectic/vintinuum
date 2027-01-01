<?php

global $wpdb;

$mode = $args[0] ?? '';
if (!in_array($mode, ['apply', 'undo'], true)) {
    WP_CLI::error('Expected apply or undo.');
}

$page = get_page_by_path('services');
if (!$page || !class_exists(\Elementor\Core\Files\CSS\Post::class)) {
    WP_CLI::error('Expected the Services page and an active Elementor installation.');
}

$rows = $wpdb->get_results($wpdb->prepare(
    "SELECT meta_id, meta_value FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key = %s",
    $page->ID,
    '_elementor_data'
));
if (count($rows) !== 1) {
    WP_CLI::error('Expected one Elementor data record for Services.');
}

$row = $rows[0];
$raw = $row->meta_value;
$elements = json_decode($raw, true);
if (!is_array($elements)) {
    WP_CLI::error('Services Elementor data is not valid JSON.');
}

$matches = array_keys(array_filter($elements, static function ($element) {
    return ($element['id'] ?? null) === '0c2f0ea' && ($element['elType'] ?? null) === 'container';
}));
if (count($matches) !== 1) {
    WP_CLI::error('Expected one top-level Services callout container with ID 0c2f0ea.');
}

$index = $matches[0];
$settings = $elements[$index]['settings'] ?? [];
$original = ['margin' => '-140', 'padding' => '188'];
$fixed = ['margin' => '0', 'padding' => '48'];
$from = $mode === 'apply' ? $original : $fixed;
$to = $mode === 'apply' ? $fixed : $original;

$current = [];
foreach ($from as $field => $value) {
    if (($settings[$field]['unit'] ?? null) !== 'px') {
        WP_CLI::error("Expected pixel units for the callout's desktop $field.");
    }
    $current[$field] = $settings[$field]['top'] ?? null;
}
if ($current === $to) {
    WP_CLI::success("Services callout is already in the requested $mode state.");
    return;
}
if ($current !== $from) {
    WP_CLI::error(
        "Services callout has unexpected desktop top margin or padding. "
        . 'Found ' . wp_json_encode($current) . '. Expected ' . wp_json_encode($from) . '.'
    );
}

// Edit the original JSON bytes so unrelated Elementor settings keep their exact encoding.
$pattern = '/("id"\s*:\s*"0c2f0ea"\s*,\s*"elType"\s*:\s*"container"\s*,\s*"settings"\s*:\s*)'
    . '(.*?)(?=,\s*"elements"\s*:)/s';
$updated = preg_replace_callback($pattern, static function ($match) use ($from, $to) {
    $callout = $match[2];
    foreach ($from as $field => $value) {
        $fieldPattern = '/("' . $field . '"\s*:\s*\{\s*"unit"\s*:\s*"px"\s*,\s*"top"\s*:\s*")'
            . preg_quote($value, '/') . '(")/';
        $callout = preg_replace($fieldPattern, '${1}' . $to[$field] . '${2}', $callout, -1, $count);
        if ($count !== 1) {
            WP_CLI::error("Could not identify one desktop $field value in the callout JSON.");
        }
    }
    return $match[1] . $callout;
}, $raw, -1, $count);

foreach ($to as $field => $value) {
    $elements[$index]['settings'][$field]['top'] = $value;
}
if ($count !== 1 || $updated === null || json_decode($updated, true) !== $elements) {
    WP_CLI::error('Could not verify that only the two callout settings would change.');
}

// Refuse a concurrent edit instead of writing back an outdated copy of the document.
$changed = $wpdb->query($wpdb->prepare(
    "UPDATE {$wpdb->postmeta} SET meta_value = %s
        WHERE meta_id = %d AND BINARY meta_value = BINARY %s",
    $updated,
    $row->meta_id,
    $raw
));
if ($changed !== 1) {
    WP_CLI::error('Services Elementor data could not be updated or changed during the operation.');
}

wp_cache_delete($page->ID, 'post_meta');
(new \Elementor\Core\Files\CSS\Post($page->ID))->delete();
delete_post_meta($page->ID, '_elementor_element_cache');
WP_CLI::success("Services callout $mode complete. Cleared the page's generated Elementor CSS and element cache.");
