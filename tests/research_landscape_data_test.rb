# frozen_string_literal: true

require "minitest/autorun"
require "yaml"

class ResearchLandscapeDataTest < Minitest::Test
  DATA_PATH = File.expand_path("../_data/research_landscape.yml", __dir__)
  PUBLICATIONS_PATH = File.expand_path("../_data/research_publications.yml", __dir__)

  REPRESENTATIVE_WORKS = {
    "ibr-dynamics" => "WRK-029",
    "operating-boundaries" => "WRK-038",
    "dynamic-decisions" => "WRK-030",
    "resilience-security" => "WRK-002",
    "trustworthy-ai" => "WRK-031",
    "engineering-agents" => "WRK-004",
    "decision-intelligence" => "WRK-040",
    "ai-infrastructure" => "WRK-003"
  }.freeze

  EXPECTED_THEME_COUNTS = {
    "ibr-dynamics" => 19,
    "operating-boundaries" => 25,
    "dynamic-decisions" => 18,
    "resilience-security" => 8,
    "trustworthy-ai" => 7,
    "engineering-agents" => 3,
    "decision-intelligence" => 6,
    "ai-infrastructure" => 4
  }.freeze

  PUBLICATION_PAGE_YEARS = {
    "WRK-016" => "2024",
    "WRK-018" => "2024",
    "WRK-020" => "2024",
    "WRK-022" => "2024",
    "WRK-027" => "2024",
    "WRK-029" => "2023",
    "WRK-030" => "2023",
    "WRK-031" => "2023",
    "WRK-033" => "2023",
    "WRK-034" => "2023",
    "WRK-040" => "2022"
  }.freeze

  def setup
    @data = YAML.safe_load(File.read(DATA_PATH), permitted_classes: [], aliases: false)
    @publications = YAML.safe_load(File.read(PUBLICATIONS_PATH), permitted_classes: [], aliases: false)
    @visions = @data.fetch("visions")
    @themes = @data.fetch("themes")
  end

  def test_portfolio_shape_and_order
    assert_equal 2, @visions.size
    assert_equal 8, @themes.size
    assert_equal @visions.keys.sort, @data.fetch("vision_order").sort
    assert_equal @themes.keys.sort, @data.fetch("theme_order").sort
  end

  def test_visions_reference_valid_themes
    @visions.each do |vision_id, vision|
      assert_match(/\AVIS-\d{3}\z/, vision.fetch("source_id"))
      assert_localized_text(vision.fetch("title"))
      assert_localized_text(vision.fetch("short_title"))
      assert_localized_text(vision.fetch("summary"))

      vision.fetch("theme_ids").each do |theme_id|
        assert @themes.key?(theme_id), "#{vision_id} references missing theme #{theme_id}"
        assert_equal vision_id, @themes.fetch(theme_id).fetch("vision")
      end
    end
  end

  def test_themes_have_bilingual_content_and_requested_representatives
    @themes.each do |theme_id, theme|
      assert_match(/\ATHM-\d{3}\z/, theme.fetch("source_id"))
      assert @visions.key?(theme.fetch("vision")), "#{theme_id} has an invalid vision"
      assert_localized_text(theme.fetch("title"))
      assert_localized_text(theme.fetch("short_title"))
      assert_localized_text(theme.fetch("summary"))
      assert_localized_list(theme.fetch("keywords"))

      refute_empty theme.fetch("questions")
      theme.fetch("questions").each { |question| assert_localized_text(question) }

      representative_id = theme.fetch("representative_work")
      assert_equal REPRESENTATIVE_WORKS.fetch(theme_id), representative_id
      representative = @publications.find { |work| work.fetch("id") == representative_id }
      refute_nil representative, "#{theme_id} references missing representative #{representative_id}"
      assert_includes representative.fetch("theme_ids"), theme_id
    end
  end

  def test_all_website_publications_are_classified_without_lifecycle_fields
    assert_equal 68, @publications.size
    expected_ids = (1..60).map { |number| format("WRK-%03d", number) } +
      %w[WRK-063 WRK-069 WRK-074 WRK-075 WRK-076 WRK-077 WRK-084 WRK-085]
    assert_equal expected_ids.sort, @publications.map { |work| work.fetch("id") }.sort

    @publications.each do |work|
      assert_match(/\AWRK-\d{3}\z/, work.fetch("id"))
      refute_empty work.fetch("title")
      assert_includes %w[en zh], work.fetch("title_language")
      assert_match(/\A\d{4}\z/, work.fetch("year"))
      refute_empty work.fetch("venue")
      assert_match(%r{\A(?:https://|/publications/#\d{4}\z)}, work.fetch("url"))
      refute_empty work.fetch("theme_ids")
      assert_equal work.fetch("theme_ids").uniq, work.fetch("theme_ids")
      work.fetch("theme_ids").each do |theme_id|
        assert @themes.key?(theme_id), "#{work.fetch('id')} references missing theme #{theme_id}"
      end
      %w[status publication_state health].each do |private_key|
        refute work.key?(private_key), "#{work.fetch('id')} exposes private lifecycle field #{private_key}"
      end
    end


    PUBLICATION_PAGE_YEARS.each do |work_id, year|
      work = @publications.find { |publication| publication.fetch("id") == work_id }
      assert_equal year, work.fetch("year")
    end
    patent = @publications.find { |publication| publication.fetch("id") == "WRK-027" }
    assert_equal "U.S. Patent", patent.fetch("venue")
    pfagent = @publications.find { |publication| publication.fetch("id") == "WRK-004" }
    assert_equal "arXiv preprint", pfagent.fetch("venue")
    assert_equal "https://arxiv.org/abs/2604.10846", pfagent.fetch("url")
    scientific_datasets = @publications.find { |publication| publication.fetch("id") == "WRK-063" }
    assert_equal "Empowering Scientific Datasets with Large Language Models", scientific_datasets.fetch("title")
    assert_equal "2024", scientific_datasets.fetch("year")
    assert_equal "SC24 Research Poster", scientific_datasets.fetch("venue")
    scholar_url = "https://scholar.google.com/citations?view_op=view_citation&hl=en&user=qqcJQ4UAAAAJ&cstart=20&pagesize=80&citation_for_view=qqcJQ4UAAAAJ:M3NEmzRMIkIC"
    assert_equal scholar_url, scientific_datasets.fetch("url")
    assert_equal ["engineering-agents"], scientific_datasets.fetch("theme_ids")

    pfbench = @publications.find { |publication| publication.fetch("id") == "WRK-074" }
    assert_equal "Power-Flow Benchmark for LLM-based Power System Agent Evaluation (PFBench)", pfbench.fetch("title")
    assert_equal "2026", pfbench.fetch("year")
    assert_equal "IEEE DataPort", pfbench.fetch("venue")
    assert_equal "https://doi.org/10.21227/jnrm-q720", pfbench.fetch("url")
    assert_equal ["engineering-agents"], pfbench.fetch("theme_ids")

    smr_cogeneration = @publications.find { |publication| publication.fetch("id") == "WRK-069" }
    assert_equal "Techno-economic boundary analysis of small modular reactor cogeneration for hyperscale data center IT and cooling loads", smr_cogeneration.fetch("title")
    assert_equal "2027", smr_cogeneration.fetch("year")
    assert_equal "Energy Conversion and Management", smr_cogeneration.fetch("venue")
    assert_equal "https://doi.org/10.1016/j.enconman.2026.122376", smr_cogeneration.fetch("url")
    assert_equal %w[ai-infrastructure dynamic-decisions], smr_cogeneration.fetch("theme_ids")

    security_operation = @publications.find { |publication| publication.fetch("id") == "WRK-084" }
    assert_equal "Security-Constrained Operation of IBR-Dominated Power Systems: Static and Dynamic Security Across Preventive and Corrective Decisions", security_operation.fetch("title")
    assert_equal "2026", security_operation.fetch("year")
    assert_equal "arXiv preprint", security_operation.fetch("venue")
    assert_equal "https://arxiv.org/abs/2608.12609", security_operation.fetch("url")
    assert_equal ["dynamic-decisions"], security_operation.fetch("theme_ids")

    education_framework = @publications.find { |publication| publication.fetch("id") == "WRK-085" }
    assert_equal "Bridging Artificial Intelligence and Power Systems Education Using a Hands-On Executable Framework", education_framework.fetch("title")
    assert_equal "2026", education_framework.fetch("year")
    assert_equal "arXiv preprint", education_framework.fetch("venue")
    assert_equal "https://arxiv.org/abs/2608.02599", education_framework.fetch("url")
    assert_equal %w[trustworthy-ai decision-intelligence], education_framework.fetch("theme_ids")

    engineering_outputs = @publications.filter_map do |publication|
      publication.fetch("id") if publication.fetch("theme_ids").include?("engineering-agents")
    end
    assert_equal %w[WRK-004 WRK-063 WRK-074], engineering_outputs.sort
    assert_equal 8, @publications.count { |work| work.fetch("url").start_with?("/publications/#") }

    actual_counts = @themes.to_h do |theme_id, _theme|
      count = @publications.count { |work| work.fetch("theme_ids").include?(theme_id) }
      [theme_id, count]
    end
    assert_equal EXPECTED_THEME_COUNTS, actual_counts
  end

  def test_public_status_labels_are_not_exposed
    labels = @data.fetch("labels")
    refute labels.key?("published")
    assert_localized_text(labels.fetch("representative_work"))
    assert_localized_text(labels.fetch("related_publications"))
  end

  def test_logic_targets_exist
    referenced_theme_ids = []

    @data.fetch("logic").each do |step|
      assert_localized_text(step.fetch("title"))
      assert_localized_text(step.fetch("description"))
      step.fetch("theme_ids").each do |theme_id|
        assert @themes.key?(theme_id), "Logic step references missing theme #{theme_id}"
        referenced_theme_ids << theme_id
      end
    end

    assert_empty @themes.keys - referenced_theme_ids.uniq,
                 "Every theme should appear in the research logic"
  end

  def test_calls_to_action_are_bilingual_and_safe
    @data.fetch("calls_to_action").each do |action|
      assert_localized_text(action.fetch("label"))
      %w[en zh].each do |language|
        url = action.fetch("url").fetch(language)
        assert url.start_with?("/", "mailto:"), "Unexpected action URL: #{url}"
      end
    end
  end

  private

  def assert_localized_text(value)
    %w[en zh].each do |language|
      assert value.key?(language), "Missing #{language} text"
      refute_empty value.fetch(language).to_s.strip
    end
  end

  def assert_localized_list(value)
    %w[en zh].each do |language|
      assert value.key?(language), "Missing #{language} list"
      refute_empty value.fetch(language)
      value.fetch(language).each { |item| refute_empty item.to_s.strip }
    end
  end
end
