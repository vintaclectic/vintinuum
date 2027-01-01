<?php
// Run through WP-CLI eval-file, with the expected and desired values.
global $wpdb;

[ $expected, $desired ] = $args;
$option = 'mf_projects_per_page';

// Compare and update in one statement so an intervening edit cannot be overwritten.
$changed = $wpdb->query( $wpdb->prepare(
	"UPDATE {$wpdb->options}
	 SET option_value = %s
	 WHERE option_name = %s AND BINARY option_value = %s",
	$desired,
	$option,
	$expected
) );

if ( false === $changed ) {
	WP_CLI::error( "Could not update {$option}." );
}

if ( 0 === $changed ) {
	$current = $wpdb->get_var( $wpdb->prepare(
		"SELECT option_value FROM {$wpdb->options} WHERE option_name = %s",
		$option
	) );
	if ( $desired === $current ) {
		WP_CLI::success( "{$option} is already {$desired}." );
		return;
	}

	$found = null === $current ? 'no value' : var_export( $current, true );
	WP_CLI::error( "Refusing to change {$option}. Expected {$expected} or {$desired}, found {$found}." );
}

wp_cache_delete( $option, 'options' );
wp_cache_delete( 'alloptions', 'options' );
WP_CLI::success( "{$option} changed from {$expected} to {$desired}." );
