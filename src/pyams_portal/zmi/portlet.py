#
# Copyright (c) 2015-2021 Thierry Florac <tflorac AT ulthar.net>
# All Rights Reserved.
#
# This software is subject to the provisions of the Zope Public License,
# Version 2.1 (ZPL).  A copy of the ZPL should accompany this distribution.
# THIS SOFTWARE IS PROVIDED "AS IS" AND ANY AND ALL EXPRESS OR IMPLIED
# WARRANTIES ARE DISCLAIMED, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
# WARRANTIES OF TITLE, MERCHANTABILITY, AGAINST INFRINGEMENT, AND FITNESS
# FOR A PARTICULAR PURPOSE.
#

"""PyAMS_portal.zmi.portlet module

This module defines portlets management components.
"""

import json

from pyramid.httpexceptions import HTTPBadRequest, HTTPNotFound
from pyramid.view import view_config
from zope.component import ComponentLookupError
from zope.interface import Interface, alsoProvides, implementer

from myams_js.interfaces import IUIConfiguration
from pyams_form.ajax import AJAXFormRenderer, ajax_form_config
from pyams_form.field import Fields
from pyams_form.form import get_form_weight
from pyams_form.interfaces import HIDDEN_MODE
from pyams_form.interfaces.form import IAJAXFormRenderer, IFormContent, IFormFields, IGroup, IInnerSubForm
from pyams_form.subform import InnerEditForm
from pyams_layer.interfaces import IPyAMSLayer
from pyams_portal.interfaces import HIDDEN_RENDERER_NAME, IPortalContext, IPortalPage, IPortalPortletsConfiguration, \
    IPortalTemplate, IPortalTemplateConfiguration, IPortalTemplateContainer, IPortletAddingInfo, IPortletConfiguration, \
    IPortletPreviewer, IPortletRenderer, IPortletRendererSettings, IPortletSettings, IPortletsRenderersThumbnails, \
    MANAGE_TEMPLATE_PERMISSION
from pyams_portal.page import check_local_template, portal_context_portlets_configuration
from pyams_portal.portlet import LOGGER
from pyams_portal.skin import PORTLETS_CACHE_NAME, PORTLETS_CACHE_NAMESPACE, PORTLETS_CACHE_REGION
from pyams_portal.zmi.interfaces import IPortalTemplatePortletEditForm, IPortletConfigurationEditor, \
    IPortletRendererSettingsEditForm
from pyams_portal.zmi.widget import RendererSelectFieldWidget
from pyams_skin.interfaces import BOOTSTRAP_SIZES
from pyams_skin.interfaces.view import IModalPage
from pyams_skin.interfaces.viewlet import IHelpViewletManager
from pyams_skin.viewlet.help import AlertMessage
from pyams_utils.adapter import ContextRequestViewAdapter, adapter_config, get_adapter_weight
from pyams_utils.cache import get_cache
from pyams_utils.dict import camel_dict, merge_dict
from pyams_utils.interfaces import MISSING_INFO
from pyams_utils.registry import get_utility
from pyams_utils.traversing import get_parent
from pyams_utils.url import absolute_url
from pyams_viewlet.viewlet import viewlet_config
from pyams_zmi.form import AdminModalAddForm, AdminModalEditForm, FormGroupChecker
from pyams_zmi.helper.event import get_json_widget_refresh_event
from pyams_zmi.interfaces import IAdminLayer, IObjectHint, IObjectLabel, TITLE_SPAN_BREAK
from pyams_zmi.interfaces.form import IFormTitle, IPropertiesEditForm
from pyams_zmi.ui.form import FormGroupCheckerUIConfiguration
from pyams_zmi.utils import get_object_label

__docformat__ = 'restructuredtext'

from pyams_portal import _  # pylint: disable=ungrouped-imports


class PortalTemplatePortletMixinForm:
    """Portal template portlet mixin form"""

    @property
    def subtitle(self):
        translate = self.request.localizer.translate
        return translate(_("Portlet: {}")).format(translate(self.portlet.label))


@adapter_config(required=(IPortalTemplate, IAdminLayer, PortalTemplatePortletMixinForm),
                provides=IFormTitle)
@adapter_config(required=(IPortalPage, IAdminLayer, PortalTemplatePortletMixinForm),
                provides=IFormTitle)
@adapter_config(required=(IPortletSettings, IAdminLayer, PortalTemplatePortletMixinForm),
                provides=IFormTitle)
def portal_template_portlet_form_title(context, request, form):
    """Portal template portlet form title getter"""
    translate = request.localizer.translate
    if IPortalTemplate.providedBy(form.initial_context):
        container = get_utility(IPortalTemplateContainer)
        return TITLE_SPAN_BREAK.format(
            get_object_label(container, request, form),
            translate(_("Portal template: {}")).format(form.initial_context.name))
    parent = get_parent(context, IPortalContext)
    page = get_parent(context, IPortalPage)
    if page.use_shared_template:
        title = translate(_("Shared template: {}")).format(page.template.name)
    else:
        title = translate(_("Local template"))
    if page.inherit_parent:
        title = translate(_("{} (inherited from parent)")).format(title)
    return TITLE_SPAN_BREAK.format(
        get_object_label(parent, request, form),
        title)


@ajax_form_config(name='add-template-portlet.html',
                  context=IPortalTemplate, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
@ajax_form_config(name='add-template-portlet.html',
                  context=IPortalPage, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
class PortalTemplatePortletAddForm(PortalTemplatePortletMixinForm, AdminModalAddForm):  # pylint: disable=abstract-method
    """Portal template portlet add form"""

    subtitle = _("New portlet")
    legend = _("New portlet properties")

    fields = Fields(IPortletAddingInfo)

    def __init__(self, context, request):
        check_local_template(context)
        super().__init__(context, request)
        self.initial_context = context

    def create_and_add(self, data):
        data = data.get(self, {})
        return self.create(data)

    def create(self, data):
        config = IPortalTemplateConfiguration(self.context)
        return config.add_portlet(data.get('portlet_name'), data.get('slot_name'))


@adapter_config(required=(IPortalTemplate, IAdminLayer, PortalTemplatePortletAddForm),
                provides=IAJAXFormRenderer)
@adapter_config(required=(IPortalPage, IAdminLayer, PortalTemplatePortletAddForm),
                provides=IAJAXFormRenderer)
class PortalTemplatePortletAddFormRenderer(ContextRequestViewAdapter):
    """Portal template portlet add form JSON renderer"""

    def render(self, changes):
        """AJAX form renderer"""
        if changes is None:
            return None
        template = self.context
        request = self.request
        translate = request.localizer.translate
        portlets_config = IPortalPortletsConfiguration(template)
        config = portlets_config.get_portlet_configuration(changes['portlet_id'])
        settings = config.settings
        previewer = request.registry.queryMultiAdapter(
            (template, request, self, settings), IPortletPreviewer)
        if previewer is not None:
            previewer.update()
        return camel_dict({
            'status': 'success',
            '@myams.events': [{
                'type': 'portal:portlet:add',
                'payload': {
                    'id': 'template-layout',
                    'slot_name': changes['slot_name'],
                    'portlet': {
                        'id': changes['portlet_id'],
                        'name': config.portlet_name,
                        'label': config.get_portlet().label,
                        'renderer': translate(settings.get_renderer().label),
                        'devices': {
                            device: settings.devices_visibility.get(device, True)
                            for device in BOOTSTRAP_SIZES
                        },
                        'preview': previewer.render() if previewer is not None else MISSING_INFO,
                        'inherit_parent': config.inherit_parent if config.can_inherit else None
                    }
                }
            }]
        })


@view_config(name='drop-template-portlet.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='drop-template-portlet.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def drop_template_portlet(request):
    """Drop portlet icon to slot"""
    template = request.context
    check_local_template(template)
    portlet_name = request.get_param('portlet_name')
    slot_name = request.get_param('slot_name')
    tmpl_config = IPortalTemplateConfiguration(template)
    changes = tmpl_config.add_portlet(portlet_name, slot_name)
    portlets_config = IPortalPortletsConfiguration(template)
    config = portlets_config.get_portlet_configuration(changes['portlet_id'])
    settings = config.settings
    previewer = request.registry.queryMultiAdapter((template, request, None, settings),
                                                   IPortletPreviewer)
    if previewer is not None:
        previewer.update()
    translate = request.localizer.translate
    return camel_dict({
        'status': 'success',
        'keep_modal_open': True,
        '@myams.events': [{
            'type': 'portal:portlet:add',
            'payload': {
                'id': 'template-layout',
                'slot_name': changes['slot_name'],
                'portlet': {
                    'id': changes['portlet_id'],
                    'name': config.portlet_name,
                    'label': translate(config.get_portlet().label),
                    'renderer': settings.get_renderer().label,
                    'devices': {
                        device: settings.devices_visibility.get(device, True)
                        for device in BOOTSTRAP_SIZES
                    },
                    'preview': changes.get('preview', MISSING_INFO),
                    'inherit_parent': config.inherit_parent if config.can_inherit else None
                }
            }
        }]
    })


@view_config(name='get-renderers.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='GET',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='get-renderers.json',
             context=IPortalContext,
             request_type=IPyAMSLayer, request_method='GET',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='get-renderers.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='GET',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def get_renderers(request):
    """Portlet settings renderer getter"""
    page_name = request.get_param('page_name', '')
    try:
        configuration = portal_context_portlets_configuration(request.context, page_name)
    except ComponentLookupError:
        raise HTTPBadRequest("Bad page name")
    try:
        portlet_id = int(request.get_param('portlet_id'))
    except (TypeError, ValueError):
        raise HTTPBadRequest("Missing portlet ID")
    portlet_config = configuration.get_portlet_configuration(portlet_id)
    if portlet_config is None:
        raise HTTPNotFound()
    translate = request.localizer.translate
    portlet = portlet_config.get_portlet()
    settings = portlet_config.editor_settings
    container = get_utility(IPortalTemplateContainer)
    thumbnails = IPortletsRenderersThumbnails(container, {})
    terms = []
    for renderer_name, renderer in sorted(request.registry.getAdapters((request.root, request, request, settings),
                                                                       IPortletRenderer),
                                          key=get_adapter_weight):
        if renderer_name == HIDDEN_RENDERER_NAME:
            src = '/--static--/pyams_portal/img/hidden.png'
        else:
            name = f'{portlet.name}::{renderer_name}' if renderer_name else portlet.name
            thumbnail = thumbnails.thumbnails.get(name)
            if thumbnail:
                src = absolute_url(thumbnail.thumbnail, request)
            else:
                src = '/--static--/pyams_portal/img/unknown.png'
        terms.append({
            'value': renderer_name,
            'label': translate(renderer.label),
            'image': src
        })
    return {
        'status': 'success',
        'options': terms
    }


@ajax_form_config(name='portlet-properties.html',
                  context=IPortalTemplate, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
@ajax_form_config(name='portlet-properties.html',
                  context=IPortalPage, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
@implementer(IPortalTemplatePortletEditForm)
class PortalTemplatePortletEditForm(PortalTemplatePortletMixinForm, AdminModalEditForm):
    """Portal template portlet properties edit form"""

    modal_class = 'modal-xl'

    portlet = None
    legend = _("Portlet properties")

    def __init__(self, context, request):
        super().__init__(context, request)
        self.initial_context = context
        portlet_id = request.get_param('form.widgets.portlet_id', type=int)
        self.portlet_config = portlet_config = IPortalPortletsConfiguration(self.context) \
            .get_portlet_configuration(portlet_id)
        if portlet_config is None:
            raise HTTPNotFound()
        self.portlet = portlet_config.get_portlet()
        self.context = portlet_config.editor_settings
        if not portlet_config.can_inherit:
            alsoProvides(self, IPortletConfigurationEditor)

    @property
    def fields(self):
        """Fields getter"""
        return Fields(IPortletConfiguration).select('portlet_id')

    @property
    def settings_factory(self):
        """Settings factory getter"""
        return self.portlet.settings_factory

    def get_ajax_handler(self):
        """AJAX form handler getter"""
        return absolute_url(self.initial_context, self.request, self.ajax_form_handler)

    def update_widgets(self, prefix=None):
        super().update_widgets(prefix)
        portlet_id = self.widgets.get('portlet_id')
        if portlet_id is not None:
            portlet_id.mode = HIDDEN_MODE


@adapter_config(required=(Interface, IAdminLayer, PortalTemplatePortletEditForm),
                provides=IAJAXFormRenderer)
class PortalTemplatePortletEditFormRenderer(AJAXFormRenderer):
    """Portal template portlet edit form renderer"""

    def render(self, changes):
        """AJAX form renderer"""
        config = IPortletConfiguration(self.form.context)
        settings = config.settings
        previewer = self.request.registry.queryMultiAdapter(
            (self.context, self.request, self.form, settings), IPortletPreviewer)
        if previewer is not None:
            previewer.update()
        translate = self.request.localizer.translate
        result = {
            'status': 'success' if changes else 'info',
            '@myams.events': [{
                'type': 'portal:portlet:reload',
                'payload': {
                    'id': 'template-layout',
                    'portlet': {
                        'id': config.portlet_id,
                        'name': config.portlet_name,
                        'label': translate(config.get_portlet().label),
                        'renderer': translate(settings.get_renderer().label),
                        'devices': {
                            device: settings.devices_visibility.get(device, True)
                            for device in BOOTSTRAP_SIZES
                        },
                        'preview': previewer.render() if previewer is not None else MISSING_INFO,
                        'inherit_parent': config.inherit_parent if config.can_inherit else None
                    }
                }
            }]
        }
        if self.request.get_param('autosubmit') is not None:
            result['keep_modal_open'] = True
        output = super().render(changes)
        if output:
            merge_dict(output, result)
        return camel_dict(result)


@adapter_config(name='inherit',
                required=(Interface, IAdminLayer, PortalTemplatePortletEditForm),
                provides=IGroup)
@implementer(IPortletConfigurationEditor)
class PortletConfigurationInheritGroup(FormGroupChecker):
    """Portlet configuration inherit group"""

    def __new__(cls, context, request, parent_form):  # pylint: disable=unused-argument
        if not parent_form.portlet_config.can_inherit:
            return None
        return FormGroupChecker.__new__(cls)

    fields = Fields(IPortletConfiguration).select('override_parent')
    checker_fieldname = 'override_parent'
    checker_mode = 'disable'

    object_data = {
        'ams-change-handler': 'MyAMS.portal.template.submitPortletEditForm'
    }

    @property
    def settings_factory(self):
        """Settings factory getter"""
        return self.parent_form.portlet.settings_factory


@adapter_config(required=(PortletConfigurationInheritGroup, IAdminLayer),
                provides=IUIConfiguration)
class PortletConfigurationInheritGroupUIConfiguration(FormGroupCheckerUIConfiguration):
    """Portlet configuration inherit group UI configuration"""

    def to_ui_config(self, **kwargs):
        return merge_dict({
            'fieldset': {
                'switch_reactions': [{
                    'submit': {
                        'payload': {
                            'autosubmit': True
                        }
                    }
                }]
            }
        }, super().to_ui_config(**kwargs))


@viewlet_config(name='help',
                context=Interface, layer=IAdminLayer, view=PortalTemplatePortletEditForm,
                manager=IHelpViewletManager, weight=10)
class PortalTemplatePortletEditFormHelp(AlertMessage):
    """Portal template portlet edit form help"""

    def __new__(cls, context, request, view, manager):  # pylint: disable=unused-argument
        if not view.portlet_config.can_inherit:
            return None
        return AlertMessage.__new__(cls)

    status = 'warning'
    _message = _("WARNING: portlet configuration is saved immediately when inherit mode is "
                 "changed!!")


@adapter_config(name='configuration',
                required=(Interface, IAdminLayer, IPortletConfigurationEditor),
                provides=IInnerSubForm)
@implementer(IPropertiesEditForm)
class PortletConfigurationEditForm(InnerEditForm):
    """Portlet configuration edit form"""

    @property
    def legend(self):
        """Legend getter"""
        if IGroup.providedBy(self.parent_form):
            return None
        return _("Portlet settings")

    border_class = ''

    @property
    def fields(self):
        """Form fields getter"""
        factory = self.parent_form.settings_factory
        fields = Fields(factory).omit('__name__', 'renderer', 'devices_visibility', 'css_class') + \
            Fields(factory).select('renderer', 'devices_visibility', 'css_class')
        fields['renderer'].widget_factory = RendererSelectFieldWidget
        return fields

    success_message = _('Data successfully updated.')
    no_changes_message = _('No changes were applied.')


@adapter_config(required=(Interface, IAdminLayer, PortletConfigurationEditForm),
                provides=IAJAXFormRenderer)
class PortletConfigurationEditFormRenderer(AJAXFormRenderer):
    """Portlet configuration edit form renderer"""

    def render(self, changes):
        """AJAX form renderer"""
        if not changes:
            return None
        # clear portlets cache on update
        LOGGER.debug("Clearing portlets cache...")
        portlets_cache = get_cache(PORTLETS_CACHE_NAME,
                                   PORTLETS_CACHE_REGION,
                                   PORTLETS_CACHE_NAMESPACE)
        portlets_cache.clear()
        # return notice on renderer update
        if (('override_parent' in changes.get(IPortletConfiguration, ())) or
                ('renderer' in changes.get(IPortletSettings, ()))):
            if not IPortletConfiguration(self.context).inherit_parent:
                result = {}
                renderer = self.context.get_renderer(self.request)
                if (renderer is not None) and \
                        (renderer.target_interface is None) and \
                        (renderer.settings_interface is not None):
                    translate = self.request.localizer.translate
                    result.update({
                        'keep_modal_open': True,
                        '@myams.events': [{
                            'type': 'toast:show',
                            'payload': {
                                'variant': 'info',
                                'title': translate(_("Updated renderer")),
                                'message': translate(_("You changed renderer selection. Don't omit to "
                                                       "check new renderer properties...")),
                                'duration': 10000
                            }
                        }]
                    })
                    result.setdefault('@myams.events', []).append(
                        get_json_widget_refresh_event(self.form, 'renderer', self.request)
                    )
                return result
        return None


@view_config(name='set-template-portlet-order.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='set-template-portlet-order.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def set_template_portlet_order(request):
    """Set template portlet order"""
    context = request.context
    check_local_template(context)
    order = json.loads(request.get_param('order'))
    order['from'] = int(order['from'])
    order['to']['portlet_ids'] = list(map(int, order['to']['portlet_ids']))
    IPortalTemplateConfiguration(context).set_portlet_order(order)
    return {
        'status': 'success'
    }


@view_config(name='delete-template-portlet.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='delete-template-portlet.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def delete_template_portlet(request):
    """Delete template portlet"""
    context = request.context
    check_local_template(context)
    config = IPortalTemplateConfiguration(context)
    config.delete_portlet(int(request.get_param('portlet_id')))
    return {
        'status': 'success'
    }


#
# Portlet renderer settings edit form
#

@ajax_form_config(name='renderer-settings.html',
                  context=IPortletSettings, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
@implementer(IPortletRendererSettingsEditForm)
class PortletRendererSettingsEditForm(AdminModalEditForm):
    """Portlet renderer settings edit form"""

    def __init__(self, context, request):
        super().__init__(context, request)
        self.renderer = self.context.get_renderer(request)

    @property
    def subtitle(self):
        """Title getter"""
        translate = self.request.localizer.translate
        return translate(_("Renderer: {}")).format(translate(self.renderer.label))

    legend = _("Renderer settings")
    modal_class = 'modal-xl'

    @property
    def fields(self):
        """Form fields getter"""
        settings = self.get_content()
        fields = self.request.registry.queryMultiAdapter((settings, self.request, self),
                                                         IFormFields)
        if fields is None:
            fields = Fields(self.renderer.settings_interface or Interface)
        return fields

    def get_groups(self):
        settings = self.get_content()
        registry = self.request.registry
        yield from sorted((adapter for name, adapter in
                           registry.getAdapters((settings, self.request, self), IGroup)),
                          key=get_form_weight)


@adapter_config(required=(IPortletSettings, IAdminLayer, PortletRendererSettingsEditForm),
                provides=IFormContent)
def get_portlet_renderer_settings_edit_form_content(context, request, form):
    """Portlet renderer settings edit form content getter"""
    return IPortletRendererSettings(context)


@adapter_config(required=(IPortletSettings, IAdminLayer, IModalPage),
                provides=IFormTitle)
def portlet_renderer_settings_edit_form_title(context, request, form):
    """Portlet renderer settings edit form title"""
    parent = context.configuration.parent
    label = get_object_label(parent, request, form, name='form-title')
    if not IPortalTemplate.providedBy(parent):
        template = parent.template
        label = '{} --- {}'.format(label,
                                   get_object_label(template, request, form, name='form-title'))
    return TITLE_SPAN_BREAK.format(
        label,
        get_object_label(context, request, form, name='form-title'))


@adapter_config(required=(Interface, IAdminLayer, PortletRendererSettingsEditForm),
                provides=IAJAXFormRenderer)
class PortletRendererSettingsEditFormRenderer(ContextRequestViewAdapter):
    """Portlet renderer settings edit form renderer"""

    def render(self, changes):
        """AJAX form renderer"""
        if not changes:
            return None
        # clear portlets cache on update
        LOGGER.debug("Clearing portlets cache...")
        portlets_cache = get_cache(PORTLETS_CACHE_NAME,
                                   PORTLETS_CACHE_REGION,
                                   PORTLETS_CACHE_NAMESPACE)
        portlets_cache.clear()
        return {
            'status': 'success',
            '@myams.message': self.request.localizer.translate(self.view.success_message)
        }


@adapter_config(required=(IPortletSettings, IAdminLayer, IModalPage),
                provides=IObjectHint)
def portlet_settings_hint(context, request, view):
    """Portlet settings hint adapter"""
    return get_object_label(context.configuration.parent, request, view,
                            name='form-title')


@adapter_config(required=(IPortletSettings, IAdminLayer, Interface),
                provides=IObjectLabel)
def portlet_settings_label(context, request, view):
    """Portlet settings label adapter"""
    translate = request.localizer.translate
    portlet = context.configuration.get_portlet()
    return translate(_("Portlet: {}")).format(translate(portlet.label))
