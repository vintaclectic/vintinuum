<?php

use Elementor\Core\Files\CSS\Post as PostCss;

if ( ! in_array( $args, [ [ 'apply' ], [ 'undo' ] ], true ) ) {
	WP_CLI::error( 'Expected apply or undo.' );
}

$apply = $args[0] === 'apply';
$from = $apply ? 'recent-work' : '';
$to = $apply ? '' : 'recent-work';
$post_id = (int) get_option( 'page_on_front' );
if ( ! $post_id || get_option( 'show_on_front' ) !== 'page' || get_post_type( $post_id ) !== 'page' ) {
	WP_CLI::error( 'Expected a static Home page.' );
}
if ( ! class_exists( PostCss::class ) ) {
	WP_CLI::error( 'Elementor post CSS support is unavailable.' );
}

global $wpdb;
$rows = $wpdb->get_results(
	$wpdb->prepare(
		"SELECT meta_id, meta_value FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key = %s",
		$post_id,
		'_elementor_data'
	)
);
if ( count( $rows ) !== 1 || $wpdb->last_error ) {
	WP_CLI::error( 'Expected exactly one Elementor data row for Home.' );
}

$row = $rows[0];
$original = $row->meta_value;
$elements = json_decode( $original, true );
if ( ! is_array( $elements ) || ! array_is_list( $elements ) ) {
	WP_CLI::error( 'Home Elementor data is not a JSON list.' );
}

// Find the original top-level container by its Elementor element ID.
$matches = array_keys( array_filter( $elements, static fn( $element ) => ( $element['id'] ?? null ) === '5d0c9ae' ) );
if ( count( $matches ) !== 1 ) {
	WP_CLI::error( 'Expected one top-level Elementor container with ID 5d0c9ae on Home.' );
}

$index = $matches[0];
$current = $elements[ $index ]['settings']['_element_id'] ?? null;
if ( ( $elements[ $index ]['elType'] ?? null ) !== 'container' || ! in_array( $current, [ $from, $to ], true ) ) {
	WP_CLI::error( 'Unexpected CSS ID or element type on container 5d0c9ae. Home was not changed.' );
}
if ( $current === $to ) {
	WP_CLI::success( $apply ? 'The Home fix is already applied.' : 'The original Home CSS ID is already restored.' );
	return;
}

$elements[ $index ]['settings']['_element_id'] = $to;
$expected_value = json_encode( $from );
$replacement = json_encode( $to );
$pattern = '/"_element_id"\s*:\s*\K' . preg_quote( $expected_value, '/' ) . '/';
$candidates = [];
preg_match_all( $pattern, $original, $locations, PREG_OFFSET_CAPTURE );
foreach ( $locations[0] as [ $value, $offset ] ) {
	// Replace only this string in the stored JSON. Preserve every other byte.
	$candidate = substr_replace( $original, $replacement, $offset, strlen( $value ) );
	if ( json_decode( $candidate, true ) === $elements ) {
		$candidates[] = $candidate;
	}
}
if ( count( $candidates ) !== 1 ) {
	WP_CLI::error( 'Could not isolate exactly one CSS ID value to change. Home was not changed.' );
}

// Compare the full value at write time so a concurrent save cannot be overwritten.
$updated = $wpdb->query(
	$wpdb->prepare(
		"UPDATE {$wpdb->postmeta} SET meta_value = %s
		WHERE meta_id = %d AND post_id = %d AND meta_key = %s AND BINARY meta_value = %s",
		$candidates[0],
		$row->meta_id,
		$post_id,
		'_elementor_data',
		$original
	)
);
if ( $updated !== 1 ) {
	WP_CLI::error( 'Home data changed during the update or the write failed. No update was applied.' );
}

wp_cache_delete( $post_id, 'post_meta' );
PostCss::create( $post_id )->delete();
delete_post_meta( $post_id, '_elementor_element_cache' );
WP_CLI::success( $apply ? 'Cleared the duplicate Home CSS ID.' : 'Restored the original Home CSS ID.' );
